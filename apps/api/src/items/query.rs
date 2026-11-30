//! Pure SQL building for the item queries: no I/O, no sqlx types. The output is a statement
//! made only of constant fragments and `$n` placeholders, plus the values to bind in order.
//! Nothing a client sends is ever spliced into the text: a sort or filter key is resolved to a
//! field id by `rules`, and ids, strings and numbers all travel as binds. `db.rs` runs the
//! result.

/// A value for a `$n` placeholder.
#[derive(Clone, Debug, PartialEq)]
pub enum Bind {
    Int(i64),
    Text(String),
}

#[derive(Debug, PartialEq)]
pub struct Built {
    pub sql: String,
    pub binds: Vec<Bind>,
}

/// One restriction on the items of a schema.
#[derive(Clone, Debug, PartialEq)]
pub enum Cond {
    /// `items.name = value` (Go's unique check on `name`).
    Name(String),
    /// The item has this value for this field (an `item_field_values` row).
    Field(i64, String),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Sort {
    Name(bool),
    CreatedAt(bool),
    UpdatedAt(bool),
    /// By the stored text of a field, like Go (so `10` sorts before `9`). `true` = descending.
    Field(i64, bool),
}

impl Default for Sort {
    fn default() -> Self {
        Self::Name(false)
    }
}

#[derive(Debug, Default, PartialEq)]
pub struct List {
    pub page: i64,
    pub per_page: i64,
    pub sort: Sort,
    /// Lowercased.
    pub search: Option<String>,
    pub has_image: Option<bool>,
    /// Items this user rated or was shared.
    pub rated_by: Option<i64>,
    pub filters: Vec<(i64, String)>,
}

pub const ITEM_COLS: &str = "i.id, COALESCE(i.name, '') AS name, i.image_url, \
    i.field_values::text AS field_values, i.user_id, \
    COALESCE(i.created_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS created_at, \
    COALESCE(i.updated_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS updated_at";

struct Sql {
    sql: String,
    binds: Vec<Bind>,
}

impl Sql {
    /// Adds a value and returns its placeholder.
    fn bind(&mut self, b: Bind) -> String {
        self.binds.push(b);
        format!("${}", self.binds.len())
    }

    fn and(&mut self, clause: &str) {
        self.sql.push_str(" AND ");
        self.sql.push_str(clause);
    }

    fn cond(&mut self, c: &Cond) {
        match c {
            Cond::Name(v) => {
                let p = self.bind(Bind::Text(v.clone()));
                self.and(&format!("i.name = {p}"));
            }
            Cond::Field(id, v) => {
                let (f, p) = (self.bind(Bind::Int(*id)), self.bind(Bind::Text(v.clone())));
                self.and(&format!(
                    "i.id IN (SELECT item_id FROM item_field_values \
                     WHERE field_id = {f} AND value = {p} AND deleted_at IS NULL)"
                ));
            }
        }
    }

    fn built(self) -> Built {
        Built {
            sql: self.sql,
            binds: self.binds,
        }
    }
}

/// `$1` is always the schema id.
fn start(head: &str, schema_id: i64) -> Sql {
    Sql {
        sql: format!("{head} FROM items i"),
        binds: vec![Bind::Int(schema_id)],
    }
}

/// Only the live items of the schema.
fn live(q: &mut Sql) {
    q.sql
        .push_str(" WHERE i.schema_id = $1 AND i.deleted_at IS NULL");
}

fn restrict(q: &mut Sql, p: &List) {
    match p.has_image {
        Some(true) => q.and("COALESCE(i.image_url, '') <> ''"),
        Some(false) => q.and("COALESCE(i.image_url, '') = ''"),
        None => {}
    }
    if let Some(term) = &p.search {
        // strpos, not LIKE: `%` and `_` in the term stay literal.
        let t = q.bind(Bind::Text(term.clone()));
        q.and(&format!("strpos(lower(i.field_values::text), {t}) > 0"));
    }
    if let Some(user) = p.rated_by {
        let u = q.bind(Bind::Int(user));
        q.and(&format!(
            "(i.id IN (SELECT item_id FROM ratings WHERE user_id = {u} AND deleted_at IS NULL) \
             OR i.id IN (SELECT r.item_id FROM rating_viewers v JOIN ratings r ON r.id = v.rating_id \
             WHERE v.user_id = {u} AND r.deleted_at IS NULL))"
        ));
    }
    for (id, value) in &p.filters {
        q.cond(&Cond::Field(*id, value.clone()));
    }
}

/// The page query and the count of everything the filters match.
pub fn list(schema_id: i64, p: &List) -> (Built, Built) {
    let mut count = start("SELECT count(*)", schema_id);
    live(&mut count);
    restrict(&mut count, p);

    let mut page = start(&format!("SELECT {ITEM_COLS}"), schema_id);
    let order = match p.sort {
        Sort::Name(desc) => format!("i.name {}", dir(desc)),
        Sort::CreatedAt(desc) => format!("i.created_at {}", dir(desc)),
        Sort::UpdatedAt(desc) => format!("i.updated_at {}", dir(desc)),
        Sort::Field(id, desc) => {
            let f = page.bind(Bind::Int(id));
            page.sql.push_str(&format!(
                " LEFT JOIN item_field_values sv ON sv.item_id = i.id \
                 AND sv.field_id = {f} AND sv.deleted_at IS NULL"
            ));
            format!("sv.value {}", dir(desc))
        }
    };
    live(&mut page);
    restrict(&mut page, p);
    let offset = (p.page - 1).saturating_mul(p.per_page);
    let (limit, offset) = (
        page.bind(Bind::Int(p.per_page)),
        page.bind(Bind::Int(offset)),
    );
    // `i.id` makes the order total, so pages never overlap.
    page.sql.push_str(&format!(
        " ORDER BY {order}, i.id LIMIT {limit} OFFSET {offset}"
    ));
    (page.built(), count.built())
}

fn dir(desc: bool) -> &'static str {
    if desc { "DESC" } else { "ASC" }
}

/// How many other live items of the schema match every condition.
pub fn count_matching(schema_id: i64, exclude: Option<i64>, conds: &[Cond]) -> Built {
    let mut q = start("SELECT count(*)", schema_id);
    live(&mut q);
    if let Some(id) = exclude {
        let p = q.bind(Bind::Int(id));
        q.and(&format!("i.id <> {p}"));
    }
    for c in conds {
        q.cond(c);
    }
    q.built()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_list_sorts_by_name_and_pages() {
        let p = List {
            page: 3,
            per_page: 20,
            ..List::default()
        };
        let (page, count) = list(7, &p);
        assert_eq!(
            count.sql,
            "SELECT count(*) FROM items i WHERE i.schema_id = $1 AND i.deleted_at IS NULL"
        );
        assert_eq!(count.binds, [Bind::Int(7)]);
        assert!(
            page.sql
                .ends_with(" ORDER BY i.name ASC, i.id LIMIT $2 OFFSET $3")
        );
        assert_eq!(page.binds, [Bind::Int(7), Bind::Int(20), Bind::Int(40)]);
    }

    #[test]
    fn values_are_always_binds() {
        let hostile = "x'; DROP TABLE items; --";
        let p = List {
            page: 1,
            per_page: 10,
            search: Some(hostile.into()),
            filters: vec![(4, hostile.into())],
            rated_by: Some(9),
            has_image: Some(true),
            ..List::default()
        };
        let (page, count) = list(1, &p);
        for built in [&page, &count] {
            assert!(!built.sql.contains("DROP"), "{}", built.sql);
            assert!(!built.sql.contains(hostile));
            assert!(built.binds.contains(&Bind::Text(hostile.into())));
        }
        assert!(
            count
                .sql
                .contains("strpos(lower(i.field_values::text), $2) > 0")
        );
        assert!(count.sql.contains("user_id = $3"));
        assert!(count.sql.contains("field_id = $4 AND value = $5"));
        assert_eq!(count.binds.len(), 5);
    }

    #[test]
    fn field_sort_joins_the_field_by_id() {
        let p = List {
            page: 1,
            per_page: 5,
            sort: Sort::Field(42, true),
            search: Some("a".into()),
            ..List::default()
        };
        let (page, count) = list(1, &p);
        assert!(!count.sql.contains("item_field_values"));
        assert!(page.sql.contains(
            "LEFT JOIN item_field_values sv ON sv.item_id = i.id AND sv.field_id = $2 \
             AND sv.deleted_at IS NULL WHERE i.schema_id = $1"
        ));
        assert!(
            page.sql
                .contains("strpos(lower(i.field_values::text), $3) > 0")
        );
        assert!(
            page.sql
                .ends_with(" ORDER BY sv.value DESC, i.id LIMIT $4 OFFSET $5")
        );
        assert_eq!(
            page.binds,
            [
                Bind::Int(1),
                Bind::Int(42),
                Bind::Text("a".into()),
                Bind::Int(5),
                Bind::Int(0)
            ]
        );
    }

    #[test]
    fn a_huge_page_does_not_overflow() {
        let p = List {
            page: i64::MAX,
            per_page: 100,
            ..List::default()
        };
        assert_eq!(list(1, &p).0.binds[2], Bind::Int(i64::MAX));
    }

    #[test]
    fn matching_excludes_the_item_itself() {
        let q = count_matching(
            2,
            Some(5),
            &[Cond::Name("Brie".into()), Cond::Field(3, "Bel".into())],
        );
        assert!(
            q.sql
                .contains("i.id <> $2 AND i.name = $3 AND i.id IN (SELECT")
        );
        assert_eq!(
            q.binds,
            [
                Bind::Int(2),
                Bind::Int(5),
                Bind::Text("Brie".into()),
                Bind::Int(3),
                Bind::Text("Bel".into())
            ]
        );
    }
}
