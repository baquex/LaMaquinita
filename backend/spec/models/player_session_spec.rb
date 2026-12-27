require "rails_helper"

RSpec.describe PlayerSession do
  it "stores only a digest of the issued token" do
    session, token = described_class.issue!
    expect(session.token_digest).not_to include(token)
    expect(session.token_digest).to eq(described_class.digest(token))
  end

  it "authenticates with the raw token and rejects others" do
    session, token = described_class.issue!
    expect(described_class.authenticate(token)).to eq(session)
    expect(described_class.authenticate("wrong")).to be_nil
    expect(described_class.authenticate(nil)).to be_nil
    expect(described_class.authenticate("x" * 500)).to be_nil
  end
end
