//! The one S3 adapter: swapping the storage provider (R2, RustFS, GCS interop, AWS) is an env
//! change, swapping the client library replaces this file. Handlers only see `Images`.

use std::sync::Arc;

use futures_util::StreamExt;
use object_store::{
    Attribute, Attributes, ObjectStore, ObjectStoreExt, PutOptions, PutPayload,
    aws::AmazonS3Builder, path::Path,
};

use crate::config::StorageConfig;

#[derive(Clone)]
pub struct Images {
    store: Arc<dyn ObjectStore>,
    /// `<scheme>://<public endpoint>/<bucket>`: the prefix of every stored `image_url`.
    public_url: String,
}

impl Images {
    pub fn new(c: &StorageConfig) -> Result<Self, object_store::Error> {
        let scheme = if c.use_ssl { "https" } else { "http" };
        let mut builder = AmazonS3Builder::new()
            .with_bucket_name(&c.bucket)
            .with_region(&c.region)
            .with_access_key_id(&c.access_key)
            .with_secret_access_key(&c.secret_key)
            .with_allow_http(!c.use_ssl);
        if !c.endpoint.is_empty() {
            builder = builder.with_endpoint(format!("{scheme}://{}", c.endpoint));
        }
        Ok(Self::with_store(
            Arc::new(builder.build()?),
            format!("{scheme}://{}/{}", c.public_endpoint, c.bucket),
        ))
    }

    pub fn with_store(store: Arc<dyn ObjectStore>, public_url: String) -> Self {
        Self { store, public_url }
    }

    /// Fail fast on a wrong bucket or credentials, like the Go API's startup `HeadBucket`.
    pub async fn check(&self) -> Result<(), object_store::Error> {
        match self.store.list(None).next().await {
            Some(Err(e)) => Err(e),
            _ => Ok(()),
        }
    }

    /// `Path::from` would percent-encode `~`, `#`, `%`... so the object key would differ from the
    /// key in the URL; `parse` keeps it as is (`.`/`..`, empty segments and control characters are
    /// rejected; `/` still splits the key).
    fn path(key: &str) -> Result<Path, object_store::Error> {
        Path::parse(key).map_err(|e| object_store::Error::Generic {
            store: "S3",
            source: Box::new(e),
        })
    }

    /// Stores the JPEG and returns its public URL (same shape as the Go API's).
    pub async fn put(&self, key: &str, jpeg: Vec<u8>) -> Result<String, object_store::Error> {
        let attributes = Attributes::from_iter([
            (Attribute::ContentType, "image/jpeg"),
            (Attribute::CacheControl, "public, max-age=86400"),
        ]);
        let opts = PutOptions {
            attributes,
            ..Default::default()
        };
        self.store
            .put_opts(&Self::path(key)?, PutPayload::from(jpeg), opts)
            .await?;
        Ok(format!("{}/{key}", self.public_url))
    }

    /// Like S3, deleting a missing object succeeds.
    pub async fn delete(&self, key: &str) -> Result<(), object_store::Error> {
        // image_url is not always ours: an empty key would address the bucket itself.
        if key.is_empty() {
            return Ok(());
        }
        match self.store.delete(&Self::path(key)?).await {
            Err(object_store::Error::NotFound { .. }) => Ok(()),
            other => other,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use object_store::{ObjectStoreExt, memory::InMemory};

    fn images() -> (Images, Arc<InMemory>) {
        let store = Arc::new(InMemory::new());
        (
            Images::with_store(store.clone(), "http://pub:9000/bucket".into()),
            store,
        )
    }

    #[tokio::test]
    async fn put_stores_the_bytes_and_returns_the_public_url() {
        let (images, store) = images();
        let url = images.put("cheese_x.jpg", b"jpeg".to_vec()).await.unwrap();
        assert_eq!(url, "http://pub:9000/bucket/cheese_x.jpg");
        let stored = store.get(&Path::from("cheese_x.jpg")).await.unwrap();
        assert_eq!(
            stored
                .attributes
                .get(&Attribute::ContentType)
                .map(|v| v.as_ref()),
            Some("image/jpeg")
        );
        assert_eq!(stored.bytes().await.unwrap().as_ref(), b"jpeg");
    }

    #[tokio::test]
    async fn delete_removes_and_tolerates_a_missing_object() {
        let (images, store) = images();
        images.put("a.jpg", vec![1]).await.unwrap();
        images.delete("a.jpg").await.unwrap();
        assert!(store.head(&Path::from("a.jpg")).await.is_err());
        images.delete("a.jpg").await.unwrap();
    }

    #[tokio::test]
    async fn keys_are_stored_exactly_as_they_appear_in_the_url() {
        let (images, store) = images();
        images.put("vin~rouge_x.jpg", vec![1]).await.unwrap();
        assert!(
            store
                .head(&Path::parse("vin~rouge_x.jpg").unwrap())
                .await
                .is_ok()
        );
        images.delete("vin~rouge_x.jpg").await.unwrap();
        assert!(
            store
                .head(&Path::parse("vin~rouge_x.jpg").unwrap())
                .await
                .is_err()
        );
        // an empty or invalid key never reaches the store as a bucket-level request
        images.delete("").await.unwrap();
        assert!(images.put("a//b.jpg", vec![1]).await.is_err());
    }

    #[tokio::test]
    async fn check_accepts_an_empty_bucket() {
        images().0.check().await.unwrap();
    }
}
