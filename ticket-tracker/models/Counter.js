const mongoose = require("mongoose");

// ticket numbers (#1, #2...) instead of mongo ids
const counterSchema = new mongoose.Schema({
  _id: String,
  seq: { type: Number, default: 0 },
});

// $inc is atomic so no duplicate numbers
counterSchema.statics.next = async function (name) {
  const counter = await this.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return counter.seq;
};

module.exports = mongoose.model("Counter", counterSchema);
