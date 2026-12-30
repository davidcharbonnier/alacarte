# Changelog

## [4.0.1](https://github.com/davidcharbonnier/alacarte/compare/admin-v4.0.0...admin-v4.0.1) (2026-12-30)


### Bug Fixes

* **admin:** clear the import error when the dialog is reopened ([acd9907](https://github.com/davidcharbonnier/alacarte/commit/acd99076d061eb50b7456a196b1708d017339638)), closes [#354](https://github.com/davidcharbonnier/alacarte/issues/354)
* **admin:** show why creating a schema failed ([f54f37b](https://github.com/davidcharbonnier/alacarte/commit/f54f37b4ce286fe57186f679c0fcce18daef4fe2)), closes [#354](https://github.com/davidcharbonnier/alacarte/issues/354)
* **api:** refuse a schema update that would create duplicates ([5163589](https://github.com/davidcharbonnier/alacarte/commit/51635890d353ac9a109486ca31114c13e006e7ac)), closes [#339](https://github.com/davidcharbonnier/alacarte/issues/339)
* **ui:** localize color picker labels ([8e29f86](https://github.com/davidcharbonnier/alacarte/commit/8e29f8616e812374f2e0b4eaf5ce69281190abb3)), closes [#322](https://github.com/davidcharbonnier/alacarte/issues/322)
* **ui:** localize icon picker labels ([bccfaf8](https://github.com/davidcharbonnier/alacarte/commit/bccfaf8b2c4611fec8f04cfbd41825022b783287)), closes [#301](https://github.com/davidcharbonnier/alacarte/issues/301)

## [4.0.0](https://github.com/davidcharbonnier/alacarte/compare/admin-v3.1.0...admin-v4.0.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* **admin:** the admin app needs the API with migration 0005.

### Features

* **admin:** edit localized schemas ([cfb0efd](https://github.com/davidcharbonnier/alacarte/commit/cfb0efd18d4783e93413e79b6f30ed79732d7579))
* **admin:** localize admin codebase strings ([698b806](https://github.com/davidcharbonnier/alacarte/commit/698b8067c2234c7e604d8491217a5d283de6440a)), closes [#229](https://github.com/davidcharbonnier/alacarte/issues/229)
* **admin:** rename option slugs, same-save groups, schema import ([2ff3b46](https://github.com/davidcharbonnier/alacarte/commit/2ff3b4624b4f8e654618d6c95b0087cc29c5f690))

## [3.1.0](https://github.com/davidcharbonnier/alacarte/compare/admin-v3.0.1...admin-v3.1.0) (2026-12-11)


### Features

* **admin:** sidebar shell, icon and colour pickers on the new theme ([51a15f3](https://github.com/davidcharbonnier/alacarte/commit/51a15f3adef87f856b76e40b7893419a0db57aac))
* **ui:** add illustrations, logo mark and design system reference ([8033e34](https://github.com/davidcharbonnier/alacarte/commit/8033e3439af78712a216ef911c6a37eaacdf0f1f)), closes [#269](https://github.com/davidcharbonnier/alacarte/issues/269) [#259](https://github.com/davidcharbonnier/alacarte/issues/259)
* **ui:** add tokens package, sage and terracotta theme and storybook on pages ([340af17](https://github.com/davidcharbonnier/alacarte/commit/340af172a8b4afec36d0f2f0d00e4f0e00b1e17d)), closes [#260](https://github.com/davidcharbonnier/alacarte/issues/260)
* **web:** desktop app shell and shared item components ([ad1168f](https://github.com/davidcharbonnier/alacarte/commit/ad1168f482f40c6452d8d3a7a3e2e0460a92c2fb))

## [3.0.1](https://github.com/davidcharbonnier/alacarte/compare/admin-v3.0.0...admin-v3.0.1) (2026-12-07)


### Bug Fixes

* **api:** mark item field_values required in the openapi spec ([adda32e](https://github.com/davidcharbonnier/alacarte/commit/adda32e14eba52bacfe2b08cff87a13e61421d49))

## [3.0.0](https://github.com/davidcharbonnier/alacarte/compare/admin-v2.1.0...admin-v3.0.0) (2026-12-04)


### ⚠ BREAKING CHANGES

* **api:** MYSQL_* env vars replaced by single DATABASE_URL

### Features

* add wine item type to admin and improve seeding screen to support file upload and display of nullable fields in both lists and details pages ([a529cc1](https://github.com/davidcharbonnier/alacarte/commit/a529cc1e6f7ff5586f35173bfa0d38b3b8cd2d56))
* **admin/client:** add badge field support to schema display ([939d2c4](https://github.com/davidcharbonnier/alacarte/commit/939d2c4d1d2dbde32b0ccae4297acdb043967eb2))
* **admin:** add chili sauce itemtype ([7715072](https://github.com/davidcharbonnier/alacarte/commit/771507233d828fabbea181b3ac38f9006de79ba9))
* **admin:** add schema management ui and api client ([fe41ed5](https://github.com/davidcharbonnier/alacarte/commit/fe41ed5254c9f846ee8dc729cb7067ccd0cbd66b))
* **admin:** Fix name of the platform ([a6ad0cd](https://github.com/davidcharbonnier/alacarte/commit/a6ad0cd5ef55f58809733a88677577c1f9fe67bc))
* **admin:** Implement coffee item type ([654a3c2](https://github.com/davidcharbonnier/alacarte/commit/654a3c284ff6d3e3de741effbd2ee71936fa5fe8))
* **admin:** Implement item image display on admin panel ([51817d7](https://github.com/davidcharbonnier/alacarte/commit/51817d756dd31c7c5121f637a73653419f16c0d7))
* **admin:** migrate from Next.js to Vite + React 19 SPA ([3208958](https://github.com/davidcharbonnier/alacarte/commit/320895879102d843f6fec9daa4fd54536c6d3008))
* **admin:** Redesign admin panel by creating a design system and dark theme support ([bf5a70a](https://github.com/davidcharbonnier/alacarte/commit/bf5a70a06c485d6a8070d15835fbf7350625e475))
* **admin:** remove legacy item-type hardcoded configuration ([07b2e2d](https://github.com/davidcharbonnier/alacarte/commit/07b2e2d8921c36c5450b3009f58ff00e038dedb5))
* **admin:** rewrite ui on tailwind and shadcn, remove mui ([c314e09](https://github.com/davidcharbonnier/alacarte/commit/c314e09878e7f975e3aaf45d17b715444e2efe2e))
* **admin:** set correct package version and cleanup changelog ([2a471d6](https://github.com/davidcharbonnier/alacarte/commit/2a471d662c94e3a4daf66f745cf4c3bdb806bfc5))
* **admin:** Update image API endpoints ([dca755c](https://github.com/davidcharbonnier/alacarte/commit/dca755cebdcaf76b3fe2ace4d272aa17f3383cf0))
* **admin:** use api-client and domain instead of axios calls ([b46f5d2](https://github.com/davidcharbonnier/alacarte/commit/b46f5d2f396899d9bc5852446b85c97a5fcb597e))
* **api:** migrate from MySQL to Postgres ([f801505](https://github.com/davidcharbonnier/alacarte/commit/f8015054fe11bb0ba558deb804a4cac321ed54da))
* **ci:** refactor ci ([5a6f34d](https://github.com/davidcharbonnier/alacarte/commit/5a6f34dfae463d2707f132f2e5ad9223fc9c6d83))
* migrate wine color to enum type, add support for checkboxes and dropdown in forms and fix some issues for wine display ([0116dc4](https://github.com/davidcharbonnier/alacarte/commit/0116dc468c5a71727855834f4958cf77bebc49a2))


### Bug Fixes

* add missing field type on admin panel ([2ad612e](https://github.com/davidcharbonnier/alacarte/commit/2ad612e2a885bd73d39ccb0be370a5bcaef9ec19))
* add package-lock.json and fix docker permissions ([bf48593](https://github.com/davidcharbonnier/alacarte/commit/bf485934b2da10c7b943d55c58553b388a633f1c))
* **admin:** commit routeTree.gen.ts and fix build pipeline ([78ce344](https://github.com/davidcharbonnier/alacarte/commit/78ce344d47ae0db9d0fd834a0087d1926952cd3d))
* **admin:** make test pass ([dc02e2d](https://github.com/davidcharbonnier/alacarte/commit/dc02e2dca3c4f4d911fec7835bfe55a4576f68fe))
* **admin:** regenerate route tree so builds leave a clean tree ([0bfbe89](https://github.com/davidcharbonnier/alacarte/commit/0bfbe8982e122a146eacf3a021e6b107d3724e92))
* **admin:** resolve react query stale-data bug in schema editor ([d4316e3](https://github.com/davidcharbonnier/alacarte/commit/d4316e32e80fd6d12986bc717a5b4e47a368e22f))
* **admin:** syncing package-lock.json and fix npm ci command in ([0a005f1](https://github.com/davidcharbonnier/alacarte/commit/0a005f1c618230409bc3bd9ff94ce33fac69b706))
* **admin:** update admin pages and layout for dynamic schemas ([6fd3e49](https://github.com/davidcharbonnier/alacarte/commit/6fd3e49ae530b366ed36ca2545b8c0d0b562f1fe))
* **admin:** Update cheese model ([0313e9b](https://github.com/davidcharbonnier/alacarte/commit/0313e9b47dadb6bb83160f864f1b87fcfe7b167c))
* **admin:** update generic components to use dynamic schema api ([6fa05bd](https://github.com/davidcharbonnier/alacarte/commit/6fa05bd8a209e2194007f5a5c79f1204d403135b))
* **admin:** Update gin model handling ([185ecc0](https://github.com/davidcharbonnier/alacarte/commit/185ecc0447944d705908de8c9029e1c1aba88df7))
* **admin:** update release rules to filter by app ([caa0d17](https://github.com/davidcharbonnier/alacarte/commit/caa0d17006b1fbe8709e601f06bd0e361c8ff747))
* **api:** serialize schema version fields and add diff display in admin ([a3db7cf](https://github.com/davidcharbonnier/alacarte/commit/a3db7cfcab7d179274cb30092d394aa8054c31a4))
