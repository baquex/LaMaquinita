require "rails_helper"

RSpec.describe Scores::NameSanitizer do
  def call(v) = described_class.call(v)

  it "trims, collapses whitespace and strips control characters" do
    expect(call("  Ana \t\n  María\u0000 ").name).to eq("Ana María")
  end

  it "accepts unicode names" do
    expect(call("José ★").valid?).to be(true)
  end

  it "reports stable error codes" do
    expect(call("   ").errors).to eq(["blank"])
    expect(call(nil).errors).to eq(["blank"])
    expect(call("x" * 21).errors).to eq(["too_long"])
    expect(call("<b>hi</b>").errors).to eq(["invalid_characters"])
  end

  it "survives invalid encodings" do
    expect(call("\xFF\xFE".dup.force_encoding("UTF-8")).valid?).to be(false)
  end
end
