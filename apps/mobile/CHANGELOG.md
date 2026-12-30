# Changelog

## [4.1.0](https://github.com/davidcharbonnier/alacarte/compare/mobile-v4.0.0...mobile-v4.1.0) (2026-12-30)


### Features

* **mobile:** list and search items across types ([33ec3ee](https://github.com/davidcharbonnier/alacarte/commit/33ec3eed06f77a475d4eeb4a0f4268783c8e6cdf)), closes [#329](https://github.com/davidcharbonnier/alacarte/issues/329)
* **mobile:** say to save again once renamed options are picked up ([4d264fc](https://github.com/davidcharbonnier/alacarte/commit/4d264fcb748b19f9eed1fed050367f4fe86542f7)), closes [#343](https://github.com/davidcharbonnier/alacarte/issues/343)


### Bug Fixes

* **domain:** an item edit no longer clears a renamed select value ([6f5c981](https://github.com/davidcharbonnier/alacarte/commit/6f5c9814dfa12fa8c5b0cec82f7f7e7ea675400d)), closes [#317](https://github.com/davidcharbonnier/alacarte/issues/317)
* **domain:** an item edit recovers when a renamed option is refused ([79ff623](https://github.com/davidcharbonnier/alacarte/commit/79ff623e3d171cf4ad689ab3ffaa0d0a4a75c91a)), closes [#331](https://github.com/davidcharbonnier/alacarte/issues/331)
* **domain:** drop filters on options the schema no longer offers ([5c5f2c7](https://github.com/davidcharbonnier/alacarte/commit/5c5f2c7faa4a1527066b0fc247e54fafbfc3140c)), closes [#313](https://github.com/davidcharbonnier/alacarte/issues/313)
* **domain:** refetch the schema on an empty category result ([10701d1](https://github.com/davidcharbonnier/alacarte/commit/10701d1597fa8bd698ad98d4cb8036cf7ba25047))
* **mobile:** follow a device language change on auto ([2edac52](https://github.com/davidcharbonnier/alacarte/commit/2edac52e2c084b0432bab4d8a1a077a770788041)), closes [#310](https://github.com/davidcharbonnier/alacarte/issues/310)
* **mobile:** let single test files exit ([10992cf](https://github.com/davidcharbonnier/alacarte/commit/10992cf1b132d7c00aae392ed5c514d15641f41a)), closes [#350](https://github.com/davidcharbonnier/alacarte/issues/350)
* **ui:** address the parity review findings ([d1067e2](https://github.com/davidcharbonnier/alacarte/commit/d1067e2212f1015e4d6ea90719d08b950ec80bf9))
* **ui:** correct the parity table rows and checklist offline steps ([4726de9](https://github.com/davidcharbonnier/alacarte/commit/4726de9f7a604dd1ba20c5e60a2fb9e26b4b2397))

## [4.0.0](https://github.com/davidcharbonnier/alacarte/compare/mobile-v3.1.2...mobile-v4.0.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* **mobile:** the mobile app needs the API with migration 0005.

### Features

* **mobile:** show localized schema texts ([abcdaaf](https://github.com/davidcharbonnier/alacarte/commit/abcdaaf4dfd4745b02295c11a964bed333ab1311))

## [3.1.2](https://github.com/davidcharbonnier/alacarte/compare/mobile-v3.1.1...mobile-v3.1.2) (2026-12-11)


### Bug Fixes

* **mobile:** hide vertical scroll bars on lists and screens ([8341660](https://github.com/davidcharbonnier/alacarte/commit/8341660fc6b4c89fa2de679c11ef133bc00df900))
* **mobile:** merge settings into the profile tab with sign out ([4584d76](https://github.com/davidcharbonnier/alacarte/commit/4584d766c84e8e4ceb72a51d5084b1b2b6cc00c9))
* **mobile:** open my list from home tiles and add progress bars and a rate button ([e9c68d0](https://github.com/davidcharbonnier/alacarte/commit/e9c68d02ca219dea345ce81c4ce365b43a0721f0))

## [3.1.1](https://github.com/davidcharbonnier/alacarte/compare/mobile-v3.1.0...mobile-v3.1.1) (2026-12-11)


### Bug Fixes

* **mobile:** wrap safe area and gesture root views with uniwind ([51ec631](https://github.com/davidcharbonnier/alacarte/commit/51ec63143543517c6af11be4fb64501381c10452))

## [3.1.0](https://github.com/davidcharbonnier/alacarte/compare/mobile-v3.0.1...mobile-v3.1.0) (2026-12-10)


### Features

* **mobile:** add ui-native package, native storybook and bundled fonts ([e2067a5](https://github.com/davidcharbonnier/alacarte/commit/e2067a518e1bdb12ab735b77ca984ed959324f2b))
* **mobile:** rebuild screens and bottom tabs on ui-native ([4736891](https://github.com/davidcharbonnier/alacarte/commit/4736891d71f0ae709b8391de4d14c4060df4fa5b)), closes [#268](https://github.com/davidcharbonnier/alacarte/issues/268) [#259](https://github.com/davidcharbonnier/alacarte/issues/259)
* **ui:** add illustrations, logo mark and design system reference ([8033e34](https://github.com/davidcharbonnier/alacarte/commit/8033e3439af78712a216ef911c6a37eaacdf0f1f)), closes [#269](https://github.com/davidcharbonnier/alacarte/issues/269) [#259](https://github.com/davidcharbonnier/alacarte/issues/259)
* **ui:** add tokens package, sage and terracotta theme and storybook on pages ([340af17](https://github.com/davidcharbonnier/alacarte/commit/340af172a8b4afec36d0f2f0d00e4f0e00b1e17d)), closes [#260](https://github.com/davidcharbonnier/alacarte/issues/260)


### Bug Fixes

* **mobile:** raise the jest timeout for loaded runners ([a9d89da](https://github.com/davidcharbonnier/alacarte/commit/a9d89daa79d75df25ea191aa1229adb1092a4a69))

## [3.0.1](https://github.com/davidcharbonnier/alacarte/compare/mobile-v3.0.0...mobile-v3.0.1) (2026-12-07)


### Bug Fixes

* **mobile:** keep paging the item list during a background refetch ([3d5597e](https://github.com/davidcharbonnier/alacarte/commit/3d5597e68f768a642d149389224977e2a437ae1c))
* **mobile:** send the item photo as a file expo fetch can read ([e8c02a8](https://github.com/davidcharbonnier/alacarte/commit/e8c02a81d30663d402aac8fedd369765328cfd15))

## 3.0.0 (2026-12-04)


### Features

* **mobile:** add connectivity gate (strict offline parity) ([092dd1f](https://github.com/davidcharbonnier/alacarte/commit/092dd1f877a985d9adedf603a0ff7956c571b01a)), closes [#123](https://github.com/davidcharbonnier/alacarte/issues/123)
* **mobile:** add expo app skeleton ([805a06c](https://github.com/davidcharbonnier/alacarte/commit/805a06caf0614cec624ce36c8a009f925113cc62))
* **mobile:** add home hub with schema cards and type counts ([c278be0](https://github.com/davidcharbonnier/alacarte/commit/c278be05732fea2a85cb8934e2bea42e4db1d662))
* **mobile:** add item detail ([f15a3a0](https://github.com/davidcharbonnier/alacarte/commit/f15a3a02c4f1617bd75cad75771e1be135209733))
* **mobile:** add item list all tab ([236a8ec](https://github.com/davidcharbonnier/alacarte/commit/236a8ec876e84062db6f40ebe14b64902aace3f3)), closes [#126](https://github.com/davidcharbonnier/alacarte/issues/126)
* **mobile:** add item list my list tab ([103e015](https://github.com/davidcharbonnier/alacarte/commit/103e015b8b2d0d0db6d067d60a98eb19816eedf5))
* **mobile:** add navigation shell, startup and session gates ([b2eea52](https://github.com/davidcharbonnier/alacarte/commit/b2eea52654c06066c1fa480cbc0e4dab9706dd05))
* **mobile:** add profile setup screen ([fe4e367](https://github.com/davidcharbonnier/alacarte/commit/fe4e3670b5a239c34a65da204be8e7e701243949)), closes [#124](https://github.com/davidcharbonnier/alacarte/issues/124)
* **mobile:** add settings screen, theme and language preferences, account deletion ([8cff960](https://github.com/davidcharbonnier/alacarte/commit/8cff96096f3209e016f9c15b5451abd5c8433274)), closes [#135](https://github.com/davidcharbonnier/alacarte/issues/135)
* **mobile:** add ui primitives, theme tokens and shared native deps ([b582e61](https://github.com/davidcharbonnier/alacarte/commit/b582e61d77581e9eb78d99c67a2f1006c6eeb669)), closes [#121](https://github.com/davidcharbonnier/alacarte/issues/121)
* **mobile:** item create and edit form ([46abf6e](https://github.com/davidcharbonnier/alacarte/commit/46abf6eceb5df0e083ac93c436f434623eb020bf))
* **mobile:** item photo from camera or gallery ([d8cc121](https://github.com/davidcharbonnier/alacarte/commit/d8cc121321eb93af7e3aaaecf44e4265d8bc57e8))
* **mobile:** privacy settings ([23193a0](https://github.com/davidcharbonnier/alacarte/commit/23193a0fa08321159c7cac366fc3064ad88f47ff))
* **mobile:** rate an item (create, edit, delete) ([1d4af5c](https://github.com/davidcharbonnier/alacarte/commit/1d4af5c8a4b9a90470b6fbce9dd3e6ebb02c7080)), closes [#132](https://github.com/davidcharbonnier/alacarte/issues/132)
* **mobile:** search and filters on the item list ([ada7742](https://github.com/davidcharbonnier/alacarte/commit/ada77428c824ffdceeafbe2b1930e84f14282ad3))
* **mobile:** share a rating ([ce4bad8](https://github.com/davidcharbonnier/alacarte/commit/ce4bad8a0095cf56845fe5dbfeae57461d9dddef))
* **web:** add settings and account ([e9e1ad2](https://github.com/davidcharbonnier/alacarte/commit/e9e1ad27693228d957d5720b693a22e6cd6a4f40)), closes [#149](https://github.com/davidcharbonnier/alacarte/issues/149)
* **web:** search and filters on the item list ([542ff88](https://github.com/davidcharbonnier/alacarte/commit/542ff889ec07aa2714089c9cedb158571cc852d1))
* **web:** server-unavailable panel ([5df8695](https://github.com/davidcharbonnier/alacarte/commit/5df86950e4ed176cd0a1713d2f32b6e165d4b23f))


### Bug Fixes

* **api:** allow re-rating an item after its rating was deleted ([afc9e27](https://github.com/davidcharbonnier/alacarte/commit/afc9e27296c890f3b92a9f6b6019a2fb9922de8c)), closes [#179](https://github.com/davidcharbonnier/alacarte/issues/179)
* **mobile:** align list badges and item form with web ([6b5ab96](https://github.com/davidcharbonnier/alacarte/commit/6b5ab9663dc4949998f0cf0cd6dc848cd149451c))
* **mobile:** close inventory audit gaps in back, hub refresh, type names and request errors ([26b5bb9](https://github.com/davidcharbonnier/alacarte/commit/26b5bb9b696a5588938d4762cd558f7257435b2b)), closes [#197](https://github.com/davidcharbonnier/alacarte/issues/197)
* **web:** close the inventory audit gaps in toasts, errors, avatar and hub refresh ([5326faf](https://github.com/davidcharbonnier/alacarte/commit/5326faf07fc4d14c9da0af5ad7b6730ba565f46c))
