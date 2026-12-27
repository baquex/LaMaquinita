require "rails_helper"

RSpec.describe Game do
  it "requires a unique, url-safe slug" do
    create(:game, slug: "breakout")
    expect(build(:game, slug: "breakout")).not_to be_valid
    expect(build(:game, slug: "Bad Slug")).not_to be_valid
    expect(build(:game, slug: "space-invaders")).to be_valid
  end

  it "restricts status values" do
    expect(build(:game, status: "nope")).not_to be_valid
  end

  it "orders by position then id" do
    b = create(:game, position: 2)
    a = create(:game, position: 1)
    expect(Game.ordered).to eq([a, b])
  end
end
