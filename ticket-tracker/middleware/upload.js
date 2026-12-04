const multer = require("multer");

// file stays in memory until the ticket is valid. max 2MB, png/jpg/pdf
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "application/pdf"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only PNG, JPG or PDF files are allowed"));
  },
}).single("attachment");

// show upload errors on the form instead of 500
module.exports = function handleUpload(req, res, next) {
  upload(req, res, (err) => {
    if (err) {
      req.uploadError =
        err.code === "LIMIT_FILE_SIZE" ? "File is too big (max 2 MB)" : err.message;
    }
    next();
  });
};
