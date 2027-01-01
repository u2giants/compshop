'use strict';

// Tencent COS (and several S3-compatible providers) require a Content-MD5 header
// on POST /?delete (DeleteMultipleObjects), whereas @aws-sdk/client-s3 v3.729+
// sends x-amz-checksum-crc32 instead. Preload this via NODE_OPTIONS=--require
// in supabase-storage so bulk deletes (supabase.storage.from(...).remove([...]))
// succeed against Tencent COS.
const crypto = require('node:crypto');
const s3 = require('/app/node_modules/@aws-sdk/client-s3');

const origSend = s3.S3Client.prototype.send;
s3.S3Client.prototype.send = function patchedCosDeleteSend(command, ...rest) {
  if (command instanceof s3.DeleteObjectsCommand && !command.__cosMd5Patched) {
    command.__cosMd5Patched = true;
    command.middlewareStack.add(
      (next) => async (args) => {
        const req = args.request;
        if (req && req.headers && typeof req.body === 'string') {
          req.headers['content-md5'] = crypto.createHash('md5').update(req.body).digest('base64');
          delete req.headers['x-amz-sdk-checksum-algorithm'];
          delete req.headers['x-amz-checksum-crc32'];
        }
        return next(args);
      },
      { name: 'cosDeleteContentMd5', step: 'build', priority: 'low' }
    );
  }
  return origSend.call(this, command, ...rest);
};
