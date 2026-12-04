// attachments go to backblaze B2 (S3 api). without B2 in .env it uses uploads/
// (render deletes local files on redeploy so we need B2 there)

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const LOCAL_DIR = path.join(__dirname, "..", "uploads");
const { B2_ENDPOINT, B2_BUCKET, B2_KEY_ID, B2_APP_KEY } = process.env;

// region from the endpoint
const B2_REGION =
  process.env.B2_REGION || ((B2_ENDPOINT || "").match(/s3\.([a-z0-9-]+)\.backblazeb2/) || [])[1];

const useB2 = Boolean(B2_ENDPOINT && B2_BUCKET && B2_KEY_ID && B2_APP_KEY);

const EXTENSIONS = { "image/png": ".png", "image/jpeg": ".jpg", "application/pdf": ".pdf" };

let s3;
function client() {
  if (!s3) {
    const { S3Client } = require("@aws-sdk/client-s3");
    s3 = new S3Client({
      endpoint: B2_ENDPOINT,
      region: B2_REGION,
      credentials: { accessKeyId: B2_KEY_ID, secretAccessKey: B2_APP_KEY },
      // B2 does not accept the extra checksum headers newer AWS SDK versions add by default
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return s3;
}

function localPath(key) {
  // basename so it stays inside uploads/
  return path.join(LOCAL_DIR, path.basename(key));
}

function notFound() {
  const err = new Error("Attachment file not found");
  err.code = "NOT_FOUND";
  return err;
}

// save file, returns info for mongo
async function save(file) {
  // random name
  const key = `attachments/${crypto.randomUUID()}${EXTENSIONS[file.mimetype] || ""}`;

  if (useB2) {
    const { PutObjectCommand } = require("@aws-sdk/client-s3");
    await client().send(
      new PutObjectCommand({
        Bucket: B2_BUCKET,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ContentLength: file.size,
      })
    );
  } else {
    await fs.promises.mkdir(LOCAL_DIR, { recursive: true });
    await fs.promises.writeFile(localPath(key), file.buffer);
  }

  return {
    storage: useB2 ? "b2" : "local",
    key,
    name: file.originalname,
    size: file.size,
    mimetype: file.mimetype,
  };
}

// send file to browser (bucket is private so it goes through us)
async function download(attachment, res) {
  let body;
  let length;

  if (attachment.storage === "b2") {
    const { GetObjectCommand } = require("@aws-sdk/client-s3");
    try {
      const object = await client().send(
        new GetObjectCommand({ Bucket: B2_BUCKET, Key: attachment.key })
      );
      body = object.Body;
      length = object.ContentLength;
    } catch (err) {
      if (err.name === "NoSuchKey" || (err.$metadata && err.$metadata.httpStatusCode === 404)) {
        throw notFound();
      }
      throw err;
    }
  } else {
    const file = localPath(attachment.key);
    const stats = await fs.promises.stat(file).catch(() => null);
    if (!stats) throw notFound();
    body = fs.createReadStream(file);
    length = stats.size;
  }

  res.attachment(attachment.name);
  res.type(attachment.mimetype || "application/octet-stream");
  if (length) res.set("Content-Length", String(length));

  // stream it
  await pipeline(body, res);
}

// delete file (just log errors)
async function remove(attachment) {
  if (!attachment || !attachment.key) return;
  try {
    if (attachment.storage === "b2") {
      const { DeleteObjectCommand } = require("@aws-sdk/client-s3");
      await client().send(new DeleteObjectCommand({ Bucket: B2_BUCKET, Key: attachment.key }));
    } else {
      await fs.promises.unlink(localPath(attachment.key));
    }
  } catch (err) {
    console.error("Could not delete attachment", attachment.key, err.message);
  }
}

module.exports = { save, download, remove, useB2 };
