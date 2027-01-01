require "rails_helper"

RSpec.describe "db/seeds" do
  def seed = load(Rails.root.join("db/seeds.rb"))

  it "can run repeatedly" do
    2.times { seed }
    expect(Game.ordered.pluck(:slug)).to eq(%w[breakout tetris pong ajolote pinatazo xolo])
  end

  { "frogger" => "ajolote", "space-invaders" => "pinatazo", "pac-man" => "xolo" }.each do |placeholder, slug|
    it "turns the #{placeholder} placeholder into #{slug}, keeping its row" do
      old = create(:game, slug: placeholder, status: "coming_soon")
      seed
      expect(old.reload).to have_attributes(slug: slug, status: "available")
      expect(Game.where(slug: placeholder)).to be_empty
    end
  end

end
