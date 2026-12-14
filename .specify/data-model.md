# Data Model

## Draft

```text
Draft
- revision: non-negative integer
- content: Content
```

A draft revision is optimistic-concurrency state. Save accepts the expected revision and returns a new revision or `REVISION_CONFLICT`.

## Content

```text
Content
- pageText: map<TextKey, string>
- images: map<ImageSlotKey, LocalAssetPath>
- imageOptions: map<ImageSlotKey, ImageOptions>
- seo: map<PageKey, SeoMetadata>
- tricks: map<TrickSlug, TrickOverride>
- products: map<ProductKey, ProductContent>
```

Unknown top-level keys and unknown slot keys are rejected.

## TextBlockDescriptor

```text
TextBlockDescriptor
- key: stable string
- page: generated page file
- section: semantic section identifier (planned descriptor)
- label: human-readable editor label
- default: source text
- kind: hero | heading | paragraph | list-item | caption | cta | legal | other
```

The current implementation exposes `key`, `page` and `default`; `section`, `label` and `kind` are the next structured metadata extension.

Validation:

- non-empty string;
- maximum 2000 characters;
- no raw `<` or `>`;
- renderer escapes text before output.

## ImageOptions

```text
ImageOptions
- fit: contain | cover
- focalX: number 0..100
- focalY: number 0..100
- alt: non-empty string, max 200 characters
```

## SeoMetadata

```text
SeoMetadata
- title: string, 10..70 characters
- description: string, 50..170 characters
- ogImage: optional local image path
```

## ProductContent

```text
ProductContent
- links:
  - wildberries: optional empty or HTTPS URL with hostname
  - ozon: optional empty or HTTPS URL with hostname
  - direct: optional empty or HTTPS URL with hostname
```

Product text parameters remain allowlisted `pageText` slots such as title, status, tagline, lead, price, warranty, specs and kit items.

## MediaAsset

```text
MediaAsset
- filename: generated UUID filename
- kind: image | video
- slot or slug: allowlisted target
- status: pending | approved
- createdBy: actor id
- approvedBy: optional actor id
- approvedAt: optional timestamp
- note: optional approval note
- sha256: content digest
```

State transition:

```text
pending --rights + placement + note--> approved
```

Only approved assets may enter a public release. Both `admin` and `editor` may approve after checklist validation.

## Release

```text
Release
- revision: monotonically increasing integer
- revisionId: rNNNNNN
- content: published Content snapshot
- publishedAt: timestamp
- publishedBy: actor id
```

Publish writes a complete staging release, validates all files/local links/media, atomically switches `current`, and rotates old releases. Rollback creates a new Release from a previous snapshot.
