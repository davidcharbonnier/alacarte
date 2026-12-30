# Changelog

## [8.1.0](https://github.com/davidcharbonnier/alacarte/compare/api-v8.0.0...api-v8.1.0) (2026-12-30)


### Features

* **api:** add the cross-type my list endpoint ([8f2560f](https://github.com/davidcharbonnier/alacarte/commit/8f2560f1c5cbe4e7bbb1a3efc2758f9bdcfa0453)), closes [#288](https://github.com/davidcharbonnier/alacarte/issues/288)
* **api:** add the cross-type search endpoint ([17cea24](https://github.com/davidcharbonnier/alacarte/commit/17cea24a7b3f949f46bbb5e312c11fcdfa6a77d7)), closes [#287](https://github.com/davidcharbonnier/alacarte/issues/287)
* **api:** seed default item-type schemas on a fresh local database ([e1951dd](https://github.com/davidcharbonnier/alacarte/commit/e1951ddc0a7d4f6a616d7623946505ed1ae721aa)), closes [#114](https://github.com/davidcharbonnier/alacarte/issues/114)


### Bug Fixes

* **api:** check a partial item update for duplicates ([5fdcdf3](https://github.com/davidcharbonnier/alacarte/commit/5fdcdf35755f8f10039c69c9775e05aa1c1b1fca)), closes [#332](https://github.com/davidcharbonnier/alacarte/issues/332)
* **api:** keep the duplicate check on when a unique field is deleted ([1469264](https://github.com/davidcharbonnier/alacarte/commit/146926486cb2aa5f0d2ae4bbb10990b69e2f7369)), closes [#345](https://github.com/davidcharbonnier/alacarte/issues/345)
* **api:** refuse a new schema whose unique fields are not among its fields ([f56e18f](https://github.com/davidcharbonnier/alacarte/commit/f56e18f739c2bd76b3e07b5ae726501ef664c5bf)), closes [#354](https://github.com/davidcharbonnier/alacarte/issues/354)
* **api:** refuse a schema update that would create duplicates ([5163589](https://github.com/davidcharbonnier/alacarte/commit/51635890d353ac9a109486ca31114c13e006e7ac)), closes [#339](https://github.com/davidcharbonnier/alacarte/issues/339)
* **api:** write a numeric item name to the name column ([0e005c4](https://github.com/davidcharbonnier/alacarte/commit/0e005c490f032e625629fa06e8003d152474f763)), closes [#338](https://github.com/davidcharbonnier/alacarte/issues/338)
* **api:** write a schema version for an update with empty fields ([93ee540](https://github.com/davidcharbonnier/alacarte/commit/93ee540d1b58ba93fa384a9cef77a7ab7c3f9840)), closes [#309](https://github.com/davidcharbonnier/alacarte/issues/309)

## [8.0.0](https://github.com/davidcharbonnier/alacarte/compare/api-v7.0.0...api-v8.0.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* **api:** the schema API shape changes. display_name, plural_name and field labels are {fr, en} objects, field group is a group key, options are {value, label} objects and items store the option slug. Migration 0005 is one-way: back up the database before deploying.

### Features

* **admin:** rename option slugs, same-save groups, schema import ([2ff3b46](https://github.com/davidcharbonnier/alacarte/commit/2ff3b4624b4f8e654618d6c95b0087cc29c5f690))
* **api:** localize dynamic schemas ([49c490b](https://github.com/davidcharbonnier/alacarte/commit/49c490b65617e378a7d2c1ed0440e30d55435c94))

## [7.0.0](https://github.com/davidcharbonnier/alacarte/compare/api-v6.0.1...api-v7.0.0) (2026-12-10)


### ⚠ BREAKING CHANGES

* **api:** schema icon and color accept only token names. Stored Material icon names and hex colours are rewritten by migration 0004. Old mobile builds show their fallback icon and grey until updated.

### Features

* **api:** lucide icon and colour token names for schemas ([9f6a0e8](https://github.com/davidcharbonnier/alacarte/commit/9f6a0e825b9b9abf07dbf8510b69be2edaa3c948))

## [6.0.1](https://github.com/davidcharbonnier/alacarte/compare/api-v6.0.0...api-v6.0.1) (2026-12-07)


### Bug Fixes

* **api:** compare select options with the text a value is stored as ([7d0112a](https://github.com/davidcharbonnier/alacarte/commit/7d0112af47236823d4d139e14a189719edc6c6ab))
* **api:** take the schema lock on schema delete and seed ([dbf5a84](https://github.com/davidcharbonnier/alacarte/commit/dbf5a8440d23d44e687e48fd6e8c687f13793375))
* **api:** validate the same text that a json number is stored as ([59d871e](https://github.com/davidcharbonnier/alacarte/commit/59d871e218a2ea8275d5c9c3c8a6ded0e0f0c46c))

## [6.0.0](https://github.com/davidcharbonnier/alacarte/compare/api-v5.0.0...api-v6.0.0) (2026-12-07)


### ⚠ BREAKING CHANGES

* **api:** field sort order, filter value coercion and search scope change for API consumers.

### Features

* **api:** jsonb-native field sort, typed filters and value-only search ([c6910b7](https://github.com/davidcharbonnier/alacarte/commit/c6910b728f2354652e6c83acb7371604e011a9a3)), closes [#218](https://github.com/davidcharbonnier/alacarte/issues/218)


### Bug Fixes

* **api:** mark item field_values required in the openapi spec ([adda32e](https://github.com/davidcharbonnier/alacarte/commit/adda32e14eba52bacfe2b08cff87a13e61421d49))
* **api:** serialize item writes and schema updates per schema ([f00944d](https://github.com/davidcharbonnier/alacarte/commit/f00944df4ac3b45bd99d12392ec2c7bf90cd89aa))
* **api:** store a json number in a text field as its plain text ([1771407](https://github.com/davidcharbonnier/alacarte/commit/17714075773495f645e00bb7132b427482b6ede7))
* **api:** store created item values typed by their field ([c8569d5](https://github.com/davidcharbonnier/alacarte/commit/c8569d56e4f3686e3cdc0d19deb032b467ec595b))

## [5.0.0](https://github.com/davidcharbonnier/alacarte/compare/api-v4.0.0...api-v5.0.0) (2026-12-06)


### ⚠ BREAKING CHANGES

* **api:** migration 0003 drops item_field_values and changes every schema ETag once. A previous image cannot read the migrated database: create a Neon branch before the prod deploy and restore it to roll back.

### Code Refactoring

* **api:** make items.field_values the only store for item values ([16a47b1](https://github.com/davidcharbonnier/alacarte/commit/16a47b10d3d0e93bd5b614bab957c1d9e39c5a1c)), closes [#217](https://github.com/davidcharbonnier/alacarte/issues/217)

## [4.0.0](https://github.com/davidcharbonnier/alacarte/compare/api-v3.0.0...api-v4.0.0) (2026-12-06)


### ⚠ BREAKING CHANGES

* **api:** the api component is now the Rust API in apps/api; the Go API (legacy/api-go, last release 3.0.0) no longer ships. Rollback

### Features

* **admin:** use api-client and domain instead of axios calls ([b46f5d2](https://github.com/davidcharbonnier/alacarte/commit/b46f5d2f396899d9bc5852446b85c97a5fcb597e))
* **api-client:** export openapi spec and generate ts client ([f09fccd](https://github.com/davidcharbonnier/alacarte/commit/f09fccd73994d89c5f56965eb28c81bcf144141c)), closes [#67](https://github.com/davidcharbonnier/alacarte/issues/67)
* **api:** add auth and users parity with the go api ([0a22aa0](https://github.com/davidcharbonnier/alacarte/commit/0a22aa0cf0fe7eae04c584b844482ba8ff73a137)), closes [#69](https://github.com/davidcharbonnier/alacarte/issues/69)
* **api:** add dynamic items parity with the go api ([7673b6e](https://github.com/davidcharbonnier/alacarte/commit/7673b6e0e9638e93d9539c84806554f9aef1e1a4))
* **api:** add images parity with the go api ([cddad1f](https://github.com/davidcharbonnier/alacarte/commit/cddad1ff32217a2307e2f8ae51b216e35814b66c))
* **api:** add rust api skeleton ([e697da0](https://github.com/davidcharbonnier/alacarte/commit/e697da0d587793a671e1ac69d35eae88a200f4cf))
* **api:** add schema registry and validation engine ([8730691](https://github.com/davidcharbonnier/alacarte/commit/873069180a2e030c5866d7ed91cb143e8339224b))
* **api:** populate item in rating responses ([16605c2](https://github.com/davidcharbonnier/alacarte/commit/16605c2c7883cb247979a74c7606776845ba37dd)), closes [#116](https://github.com/davidcharbonnier/alacarte/issues/116)
* **api:** ratings, sharing, privacy parity ([a5cc8f6](https://github.com/davidcharbonnier/alacarte/commit/a5cc8f68e4e29b138bd138ca56c6643c8298b1fe)), closes [#72](https://github.com/davidcharbonnier/alacarte/issues/72)
* **domain:** add runtime validators from dynamic schemas ([9efe5a1](https://github.com/davidcharbonnier/alacarte/commit/9efe5a18edb51afbc97e01b49b0fe29896fcd458))


### Bug Fixes

* **api:** allow re-rating an item after its rating was deleted ([afc9e27](https://github.com/davidcharbonnier/alacarte/commit/afc9e27296c890f3b92a9f6b6019a2fb9922de8c)), closes [#179](https://github.com/davidcharbonnier/alacarte/issues/179)
* **api:** bound the origin length matched against cors patterns ([82e8be5](https://github.com/davidcharbonnier/alacarte/commit/82e8be5440d17a6c8600b09ba1f659918aed5649))
* **api:** match go's cors answers exactly and drop the cors gap ([2977052](https://github.com/davidcharbonnier/alacarte/commit/297705224ab6da8bc247d346da3e1b9ccd6b3a22))
* **api:** serve cors from the allowed origins setting like the go api ([61bbf71](https://github.com/davidcharbonnier/alacarte/commit/61bbf71146ebcb9abd9c3462dad4a4273cb37712))


### Continuous Integration

* **api:** release and deploy the rust api from apps/api ([c8cf58a](https://github.com/davidcharbonnier/alacarte/commit/c8cf58afaafb8e7373c8a17cbdcb13d496753ee0))
