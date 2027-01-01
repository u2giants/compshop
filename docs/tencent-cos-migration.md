---
summary: "Live Tencent COS storage in Shanghai for CompShop: settings, Content-MD5 delete hook, cutover from MinIO, and rollback."
kind: guide
status: current
read-when: "Configuring, auditing, troubleshooting, or rolling back CompShop production storage."
---

# Tencent Cloud COS storage

Production storage for CompShop (`supabase-storage` in Coolify service `supabase-compshop`,
UUID `lc7f483hklyq89eej67idpbx`) since 2026-12-31. Files live in mainland China
(`ap-shanghai`) and are served through `https://api.comp.designflow.app/storage/v1/...`
from the Hong Kong CN2 GIA VPS (`185.194.148.230`).

- Bucket: `compshop-1422731730`, region `ap-shanghai`, private read/write, single-zone,
  global acceleration off.
- Access: CAM sub-user `compshop-app` (User ID `200001810529`, programmatic access only,
  no console login), custom policy `compshop-bucket-only` (Policy ID `299970747`, version 2),
  credentials in 1Password vault `vibe_coding` item `yul7s3k2p3urs7kui76cjp7m7m`
  (`Tencent COS key - CompShop compshop-1422731730 (ap-shanghai, read-write-delete on this bucket only)`).
- Policy scope: object read, write, multipart, copy, and delete (including
  `name/cos:DeleteMultipleObjects`) plus `GetBucket` / `HeadBucket` / `ListMultipartUploads`
  on `compshop-1422731730` and `compshop-1422731730/*` only. It cannot change bucket
  settings or access other buckets.
- Creating a new sub-user key in the Tencent Cloud console triggers a CAPTCHA that a person
  must solve. The `SecretKey` is shown only once at creation.

## Settings on `supabase-storage`

Configured in Coolify service `lc7f483hklyq89eej67idpbx` (`docker_compose_raw` + service
environment variables) and mirrored on disk at
`/data/coolify/services/lc7f483hklyq89eej67idpbx/`:

```dotenv
STORAGE_BACKEND=s3
STORAGE_S3_BUCKET=compshop-1422731730
STORAGE_S3_ENDPOINT=https://cos.ap-shanghai.myqcloud.com
STORAGE_S3_REGION=ap-shanghai
STORAGE_S3_FORCE_PATH_STYLE=false
STORAGE_S3_DISABLE_CHECKSUM=true
COS_ACCESS_KEY_ID=<from 1Password yul7s3k2p3urs7kui76cjp7m7m>
COS_SECRET_ACCESS_KEY=<from 1Password yul7s3k2p3urs7kui76cjp7m7m>
NODE_OPTIONS=--require /opt/cos-delete-md5.cjs
```

Volume mount on `supabase-storage`:

```yaml
- './volumes/storage-fixes/cos-delete-md5.cjs:/opt/cos-delete-md5.cjs:ro'
```

Authoritative hook source in this repo: `selfhost/cos-delete-md5.cjs`.

### Why `cos-delete-md5.cjs` is required

`supabase/storage-api:v1.44.2` bundles `@aws-sdk/client-s3` `v3.1003.0`. Even with
`STORAGE_S3_DISABLE_CHECKSUM=true` (`requestChecksumCalculation: "WHEN_REQUIRED"`), AWS
SDK v3 sends `x-amz-checksum-crc32` instead of `Content-MD5` on `DeleteObjectsCommand`
(`POST /?delete`). Tencent COS rejects that request with
`Missing required header for this request: Content-MD5`. Preloading
`selfhost/cos-delete-md5.cjs` attaches `Content-MD5` and removes the CRC32 headers only
for `DeleteObjectsCommand`, so `supabase.storage.from(...).remove([...])` works against
Tencent COS without building a custom Storage API image.

### Image transformations (`imgproxy`)

`supabase-storage` generates a short-lived presigned HTTPS GET URL against Tencent COS
and passes it to `imgproxy:8080`, which fetches directly over HTTPS. No local filesystem
copy is required for image resizing.

## Cutover on 2026-12-31

- All 2,006 objects (1,990 in `photos`, 16 in `retailer-logos`; 4,932,170,632 bytes / ~4.59 GiB)
  were copied from local MinIO (`stub/storage-single-tenant/`) to `compshop-1422731730`
  with streamed byte-length and MD5/ETag verification.
- The 1,416 legacy pre-versioning objects were normalized via server-side COS `CopyObject`
  to their exact `storage-single-tenant/<bucket>/<name>/<version>` keys expected by
  `supabase/storage-api`, and all 2,006 `storage.objects` rows matched COS byte sizes with
  zero missing objects or mismatches.
- Pre-switch host backups were saved on the VPS at:
  - `/data/coolify/services/lc7f483hklyq89eej67idpbx/docker-compose.yml.bak-before-tencent-cos-20261231`
  - `/data/coolify/services/lc7f483hklyq89eej67idpbx/.env.bak-before-tencent-cos-20261231`
- Post-cutover live proof through `https://api.comp.designflow.app/storage/v1/` passed on
  2026-12-31: public retailer-logo GET (5,239 bytes), signed GET of an older migrated
  photo (2,236,098 bytes) and a newer versioned photo (1,092,338 bytes), `imgproxy`
  400×400 cover resize fetched directly from COS (40,841 bytes), upload of two test PNGs
  confirmed present in `compshop-1422731730` and absent from MinIO, exact readback, and
  bulk delete via `DELETE /storage/v1/object/photos` confirmed gone from COS.
- Local MinIO (`supabase-minio-lc7f483hklyq89eej67idpbx`) and its `/volumes/storage` data
  were left untouched on the VPS for rollback until Albert decides to remove them.

## Roll back

1. Copy any objects uploaded after 2026-12-31 from `compshop-1422731730` back to local
   MinIO (`stub/storage-single-tenant/`).
2. In Coolify service `lc7f483hklyq89eej67idpbx` (and on-disk
   `/data/coolify/services/lc7f483hklyq89eej67idpbx/docker-compose.yml`), restore the
   `supabase-storage` S3 env vars to MinIO (`STORAGE_S3_BUCKET=stub`,
   `STORAGE_S3_ENDPOINT=http://supabase-minio:9000`, `STORAGE_S3_FORCE_PATH_STYLE=true`,
   `STORAGE_S3_REGION=us-east-1`, `AWS_ACCESS_KEY_ID=${SERVICE_USER_MINIO}`,
   `AWS_SECRET_ACCESS_KEY=${SERVICE_PASSWORD_MINIO}`) and remove `NODE_OPTIONS`.
3. Recreate only `supabase-storage` (`docker compose up -d --no-deps --force-recreate supabase-storage`)
   and verify a public logo, a signed photo fetch, a thumbnail transform, and an upload.
