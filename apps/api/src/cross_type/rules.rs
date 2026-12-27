//! Pure rules of the cross-type lists: the shape of an entry and of a page. No I/O.

use super::{CrossTypeItem, MyRating, Page, RatedItem, TypeInfo, db::RatedRow};
use crate::{
    items::rules::{ItemRow, item_out, total_pages},
    schemas::{registry::Schema, rules::text_out},
};

pub fn ids(types: &[Schema]) -> Vec<i64> {
    types.iter().map(|t| t.id).collect()
}

/// The entry of an item row of type `schema_id`; `None` when `types` lacks that type (never for
/// rows queried with the ids of `types`).
fn entry(row: ItemRow, schema_id: i64, types: &[Schema]) -> Option<CrossTypeItem> {
    let schema = types.iter().find(|t| t.id == schema_id)?;
    Some(CrossTypeItem {
        item_type: TypeInfo {
            name: schema.name.clone(),
            display_name: text_out(&schema.display_name),
            plural_name: text_out(&schema.plural_name),
            icon: schema.icon.clone(),
            color: schema.color.clone(),
        },
        item: item_out(row, schema),
    })
}

/// In row order.
pub fn rated_items(rows: Vec<RatedRow>, types: &[Schema]) -> Vec<RatedItem> {
    rows.into_iter()
        .filter_map(|r| {
            Some(RatedItem {
                entry: entry(r.item, r.schema_id, types)?,
                rating: MyRating {
                    id: r.rating_id,
                    grade: r.grade,
                    note: r.note,
                    created_at: r.rated_at,
                    updated_at: r.rating_updated_at,
                },
            })
        })
        .collect()
}

pub fn page<T>(items: Vec<T>, total: i64, page: i64, per_page: i64) -> Page<T> {
    Page {
        items,
        total,
        page,
        per_page,
        total_pages: total_pages(total, per_page),
    }
}

#[cfg(test)]
mod tests {
    use chrono::DateTime;
    use serde_json::json;

    use super::*;

    fn schema(id: i64, name: &str) -> Schema {
        Schema {
            id,
            name: name.into(),
            display_name: r#"{"fr":"Vin","en":"Wine"}"#.into(),
            plural_name: r#"{"fr":"Vins","en":"Wines"}"#.into(),
            groups: "[]".into(),
            icon: "wine".into(),
            color: "grape".into(),
            is_active: true,
            unique_fields: String::new(),
            fields: vec![],
        }
    }

    fn row(item: i64, schema_id: i64) -> RatedRow {
        RatedRow {
            item: ItemRow {
                id: item,
                name: "n".into(),
                image_url: None,
                field_values: "{}".into(),
                user_id: 2,
                created_at: DateTime::UNIX_EPOCH,
                updated_at: DateTime::UNIX_EPOCH,
            },
            schema_id,
            rating_id: 10 + item,
            grade: 4.5,
            note: "good".into(),
            rated_at: DateTime::UNIX_EPOCH,
            rating_updated_at: DateTime::UNIX_EPOCH,
        }
    }

    #[test]
    fn entries_carry_their_type_and_keep_the_row_order() {
        let types = [schema(1, "wine"), schema(2, "gin")];
        let out = rated_items(vec![row(7, 2), row(8, 1), row(9, 3)], &types);
        let v = serde_json::to_value(page(out, 3, 1, 2)).unwrap();
        assert_eq!(v["items"].as_array().unwrap().len(), 2);
        assert_eq!(v["items"][0]["type"]["name"], json!("gin"));
        assert_eq!(v["items"][0]["type"]["plural_name"]["fr"], json!("Vins"));
        assert_eq!(v["items"][0]["item"]["id"], json!(7));
        assert_eq!(v["items"][0]["item"]["schema_type"], json!("gin"));
        assert_eq!(v["items"][0]["rating"]["id"], json!(17));
        assert_eq!(v["items"][1]["type"]["name"], json!("wine"));
        assert_eq!(v["total_pages"], json!(2));
    }
}
