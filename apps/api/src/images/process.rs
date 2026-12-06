//! Decode, orient, shrink and re-encode an upload as JPEG, like `processImage` in
//! `api-v3.0.0:apps/api/utils/image_validation.go`. Pure: bytes in, bytes out.

use std::io::Cursor;

use image::{
    DynamicImage, ImageDecoder, ImageEncoder, ImageReader, Rgb, RgbImage,
    codecs::jpeg::JpegEncoder,
    imageops::{self, FilterType},
};

use super::rules;

const JPEG_QUALITY: u8 = 85;
// Sharpening after a shrink compensates the resampling blur (Go: `imaging.Sharpen(img, 0.5)`).
const SHARPEN_SIGMA: f32 = 0.5;

fn decode_error(e: impl std::fmt::Display) -> String {
    format!("failed to decode image: {e}. File may be corrupted")
}

/// Validated JPEG bytes to store. Errors are 400 messages.
pub fn process(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut decoder = ImageReader::new(Cursor::new(data))
        .with_guessed_format()
        .map_err(decode_error)?
        .into_decoder()
        .map_err(decode_error)?;
    // Check the size from the header first: never allocate a huge bitmap for a rejected upload.
    let (width, height) = decoder.dimensions();
    rules::validate_dimensions(width, height)?;
    let orientation = decoder
        .orientation()
        .unwrap_or(image::metadata::Orientation::NoTransforms);
    let mut img = DynamicImage::from_decoder(decoder).map_err(decode_error)?;
    img.apply_orientation(orientation);

    if let Some((w, h)) = rules::fit(img.width(), img.height()) {
        img = DynamicImage::ImageRgba8(imageops::unsharpen(
            &img.resize_exact(w, h, FilterType::Lanczos3).into_rgba8(),
            SHARPEN_SIGMA,
            0,
        ));
    }

    let rgb = flatten_on_black(img);
    let mut out = Vec::new();
    JpegEncoder::new_with_quality(&mut out, JPEG_QUALITY)
        .write_image(
            &rgb,
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(|e| format!("failed to encode image: {e}"))?;
    Ok(out)
}

// Go's JPEG encoder reads alpha-premultiplied colours, so transparent areas come out black.
fn flatten_on_black(img: DynamicImage) -> RgbImage {
    let rgba = img.into_rgba8();
    RgbImage::from_fn(rgba.width(), rgba.height(), |x, y| {
        let [r, g, b, a] = rgba.get_pixel(x, y).0;
        let scale = |c: u8| (u16::from(c) * u16::from(a) / 255) as u8;
        Rgb([scale(r), scale(g), scale(b)])
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgba, RgbaImage};

    fn encode(img: &DynamicImage, format: ImageFormat) -> Vec<u8> {
        let mut out = Cursor::new(Vec::new());
        img.write_to(&mut out, format).unwrap();
        out.into_inner()
    }

    fn solid(w: u32, h: u32) -> DynamicImage {
        DynamicImage::ImageRgb8(RgbImage::from_pixel(w, h, Rgb([200, 100, 50])))
    }

    fn decoded(jpeg: &[u8]) -> DynamicImage {
        image::load_from_memory_with_format(jpeg, ImageFormat::Jpeg).unwrap()
    }

    #[test]
    fn small_png_is_reencoded_as_jpeg_at_the_same_size() {
        let out = process(&encode(&solid(120, 100), ImageFormat::Png)).unwrap();
        assert!(out.starts_with(b"\xFF\xD8\xFF"));
        assert_eq!((decoded(&out).width(), decoded(&out).height()), (120, 100));
    }

    #[test]
    fn large_image_is_shrunk_to_fit_1200() {
        let out = process(&encode(&solid(2400, 1200), ImageFormat::Png)).unwrap();
        assert_eq!((decoded(&out).width(), decoded(&out).height()), (1200, 600));
    }

    #[test]
    fn webp_is_accepted() {
        let out = process(&encode(&solid(150, 150), ImageFormat::WebP)).unwrap();
        assert_eq!(decoded(&out).width(), 150);
    }

    #[test]
    fn dimension_limits_apply_before_decoding_pixels() {
        let err = process(&encode(&solid(90, 90), ImageFormat::Png)).unwrap_err();
        assert_eq!(err, "image too small (90x90). Minimum dimensions: 100x100");
    }

    #[test]
    fn corrupt_data_is_a_decode_error() {
        let mut png = encode(&solid(120, 120), ImageFormat::Png);
        png.truncate(png.len() / 2);
        let err = process(&png).unwrap_err();
        assert!(err.starts_with("failed to decode image"), "{err}");
    }

    #[test]
    fn transparent_pixels_become_black() {
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(100, 100, Rgba([255, 255, 255, 0])));
        let out = decoded(&process(&encode(&img, ImageFormat::Png)).unwrap()).into_rgb8();
        assert!(out.get_pixel(50, 50).0.iter().all(|&c| c < 8));
    }

    /// A JPEG whose EXIF says "rotate 90° clockwise" (orientation 6) must come out upright.
    #[test]
    fn exif_orientation_is_applied() {
        let jpeg = encode(&solid(200, 100), ImageFormat::Jpeg);
        let exif: &[u8] =
            b"Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0";
        let mut with_exif = jpeg[..2].to_vec();
        with_exif.extend([0xFF, 0xE1]);
        with_exif.extend((exif.len() as u16 + 2).to_be_bytes());
        with_exif.extend(exif);
        with_exif.extend(&jpeg[2..]);
        let out = decoded(&process(&with_exif).unwrap());
        assert_eq!((out.width(), out.height()), (100, 200));
    }
}
