# Changelog

## [2.1.0](https://github.com/davidcharbonnier/alacarte/compare/web-v2.0.0...web-v2.1.0) (2026-12-30)


### Features

* **web:** french landing page, live apk link and security headers ([beb0ba0](https://github.com/davidcharbonnier/alacarte/commit/beb0ba0889514f0e5e57594f745751bccfe408f8)), closes [#291](https://github.com/davidcharbonnier/alacarte/issues/291)
* **web:** list and search items across types ([4a3f0a0](https://github.com/davidcharbonnier/alacarte/commit/4a3f0a0816c4e485877a5d92e0c2c36335ea26d9)), closes [#329](https://github.com/davidcharbonnier/alacarte/issues/329)
* **web:** say to save again once renamed options are picked up ([308c8d3](https://github.com/davidcharbonnier/alacarte/commit/308c8d37d1e179f7635a15023d870d2c7c43bc63)), closes [#343](https://github.com/davidcharbonnier/alacarte/issues/343)


### Bug Fixes

* **domain:** an item edit no longer clears a renamed select value ([6f5c981](https://github.com/davidcharbonnier/alacarte/commit/6f5c9814dfa12fa8c5b0cec82f7f7e7ea675400d)), closes [#317](https://github.com/davidcharbonnier/alacarte/issues/317)
* **domain:** an item edit recovers when a renamed option is refused ([79ff623](https://github.com/davidcharbonnier/alacarte/commit/79ff623e3d171cf4ad689ab3ffaa0d0a4a75c91a)), closes [#331](https://github.com/davidcharbonnier/alacarte/issues/331)
* **domain:** drop filters on options the schema no longer offers ([5c5f2c7](https://github.com/davidcharbonnier/alacarte/commit/5c5f2c7faa4a1527066b0fc247e54fafbfc3140c)), closes [#313](https://github.com/davidcharbonnier/alacarte/issues/313)
* **domain:** refetch the schema on an empty category result ([10701d1](https://github.com/davidcharbonnier/alacarte/commit/10701d1597fa8bd698ad98d4cb8036cf7ba25047))
* **web:** wrap the apk button so the french landing fits 320 px ([ee1428f](https://github.com/davidcharbonnier/alacarte/commit/ee1428f430bf42208bc2f8d9780a8daebd8ab101)), closes [#291](https://github.com/davidcharbonnier/alacarte/issues/291)

## [2.0.0](https://github.com/davidcharbonnier/alacarte/compare/web-v1.1.1...web-v2.0.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* **web:** the web app needs the API with migration 0005.

### Features

* **web:** show localized schema texts ([2ad9aaf](https://github.com/davidcharbonnier/alacarte/commit/2ad9aaf62653265f65d99db62a69228b76787d35))

## [1.1.1](https://github.com/davidcharbonnier/alacarte/compare/web-v1.1.0...web-v1.1.1) (2026-12-11)


### Bug Fixes

* **web:** merge settings into the profile page and drop the avatar menu ([7b65fb4](https://github.com/davidcharbonnier/alacarte/commit/7b65fb460339b28a4eb594ccca382a4b225017f9))
* **web:** open my list from home tiles and add a rate button ([dbfd566](https://github.com/davidcharbonnier/alacarte/commit/dbfd566c8fef49293e2016c2e178a98b9a8b6e45))

## [1.1.0](https://github.com/davidcharbonnier/alacarte/compare/web-v1.0.1...web-v1.1.0) (2026-12-10)


### Features

* **admin:** sidebar shell, icon and colour pickers on the new theme ([51a15f3](https://github.com/davidcharbonnier/alacarte/commit/51a15f3adef87f856b76e40b7893419a0db57aac))
* **ui:** add illustrations, logo mark and design system reference ([8033e34](https://github.com/davidcharbonnier/alacarte/commit/8033e3439af78712a216ef911c6a37eaacdf0f1f)), closes [#269](https://github.com/davidcharbonnier/alacarte/issues/269) [#259](https://github.com/davidcharbonnier/alacarte/issues/259)
* **ui:** add tokens package, sage and terracotta theme and storybook on pages ([340af17](https://github.com/davidcharbonnier/alacarte/commit/340af172a8b4afec36d0f2f0d00e4f0e00b1e17d)), closes [#260](https://github.com/davidcharbonnier/alacarte/issues/260)
* **web:** desktop app shell and shared item components ([ad1168f](https://github.com/davidcharbonnier/alacarte/commit/ad1168f482f40c6452d8d3a7a3e2e0460a92c2fb))
* **web:** pre-rendered landing page ([83723a1](https://github.com/davidcharbonnier/alacarte/commit/83723a1f3359548936ffbd2f3ec704de43f421bb)), closes [#265](https://github.com/davidcharbonnier/alacarte/issues/265)
* **web:** rebuild screens on the new design system ([28a56d4](https://github.com/davidcharbonnier/alacarte/commit/28a56d4a0b19ed8ae573a4efaa27e37ba5f35834)), closes [#264](https://github.com/davidcharbonnier/alacarte/issues/264) [#259](https://github.com/davidcharbonnier/alacarte/issues/259)

## [1.0.1](https://github.com/davidcharbonnier/alacarte/compare/web-v1.0.0...web-v1.0.1) (2026-12-07)


### Bug Fixes

* **api:** mark item field_values required in the openapi spec ([adda32e](https://github.com/davidcharbonnier/alacarte/commit/adda32e14eba52bacfe2b08cff87a13e61421d49))

## 1.0.0 (2026-12-04)


### Features

* **web:** add home hub ([7fd84ed](https://github.com/davidcharbonnier/alacarte/commit/7fd84edfbd60d6e01090406ee9ffc0e5256d369c))
* **web:** add item list all tab ([b953397](https://github.com/davidcharbonnier/alacarte/commit/b9533978f6045ebe8060d9dc6c919c0d27c53a1d)), closes [#140](https://github.com/davidcharbonnier/alacarte/issues/140)
* **web:** add item list my list tab ([48f5c20](https://github.com/davidcharbonnier/alacarte/commit/48f5c20b24f252eb018e322cdd6542ab86aa7267))
* **web:** add route table, session gates and avatar menu ([67e0bf0](https://github.com/davidcharbonnier/alacarte/commit/67e0bf040ef6973b1c11828e708d4e6c321b1926))
* **web:** add settings and account ([e9e1ad2](https://github.com/davidcharbonnier/alacarte/commit/e9e1ad27693228d957d5720b693a22e6cd6a4f40)), closes [#149](https://github.com/davidcharbonnier/alacarte/issues/149)
* **web:** add web app skeleton ([1e36c33](https://github.com/davidcharbonnier/alacarte/commit/1e36c33e6a6b29ddc99173d11021892577b6ec4f))
* **web:** item create and edit form ([83c6774](https://github.com/davidcharbonnier/alacarte/commit/83c6774a443dd4fab79efbb0504fc69bd329e5fd))
* **web:** item detail ([81e8abf](https://github.com/davidcharbonnier/alacarte/commit/81e8abf80c6223ce715d7e0b37222d145704d68b))
* **web:** item image section in the item form ([6563459](https://github.com/davidcharbonnier/alacarte/commit/65634590754d89b6b44beb213762a1d1de1e1930))
* **web:** mirror mobile my list ordering and refresh ([2e8749a](https://github.com/davidcharbonnier/alacarte/commit/2e8749a5d64fc3dfc84fab141b9a9c61e8ac5739))
* **web:** privacy settings ([a728f3a](https://github.com/davidcharbonnier/alacarte/commit/a728f3a1fb43938c5341066011d2121a4fc8818c)), closes [#148](https://github.com/davidcharbonnier/alacarte/issues/148)
* **web:** profile setup ([962b253](https://github.com/davidcharbonnier/alacarte/commit/962b2530e0768bd501b345271e1940ba69143df7))
* **web:** rate an item (create, edit, delete) ([ffdb832](https://github.com/davidcharbonnier/alacarte/commit/ffdb832a6fbda890e736cfe602e4f18a876a91bf)), closes [#146](https://github.com/davidcharbonnier/alacarte/issues/146)
* **web:** search and filters on the item list ([542ff88](https://github.com/davidcharbonnier/alacarte/commit/542ff889ec07aa2714089c9cedb158571cc852d1))
* **web:** server-unavailable panel ([5df8695](https://github.com/davidcharbonnier/alacarte/commit/5df86950e4ed176cd0a1713d2f32b6e165d4b23f))
* **web:** share a rating ([b968a27](https://github.com/davidcharbonnier/alacarte/commit/b968a27b4c492c2d872c8db3fb27be6c63db13ea))


### Bug Fixes

* **api:** allow re-rating an item after its rating was deleted ([afc9e27](https://github.com/davidcharbonnier/alacarte/commit/afc9e27296c890f3b92a9f6b6019a2fb9922de8c)), closes [#179](https://github.com/davidcharbonnier/alacarte/issues/179)
* **mobile:** align list badges and item form with web ([6b5ab96](https://github.com/davidcharbonnier/alacarte/commit/6b5ab9663dc4949998f0cf0cd6dc848cd149451c))
* **mobile:** close inventory audit gaps in back, hub refresh, type names and request errors ([26b5bb9](https://github.com/davidcharbonnier/alacarte/commit/26b5bb9b696a5588938d4762cd558f7257435b2b)), closes [#197](https://github.com/davidcharbonnier/alacarte/issues/197)
* **web:** close the inventory audit gaps in toasts, errors, avatar and hub refresh ([5326faf](https://github.com/davidcharbonnier/alacarte/commit/5326faf07fc4d14c9da0af5ad7b6730ba565f46c))
