require "rails_helper"

RSpec.describe Scores::Validators::Ajolote do
  let(:game) { create(:game, slug: "ajolote") }
  let(:run) { create(:game_run, game: game, started_at: 120.seconds.ago) }
  let(:stats) { { "level" => 3, "levelsCompleted" => 2, "flowers" => 7, "hops" => 200, "dives" => 4, "timeSeconds" => 110 } }
  let(:least) { 7 * 100 + 250 * (1 + 2) }

  def check(score, stats = self.stats, r = run) = Scores::Validator.call(game, r, score, stats)

  it "accepts scores between dry and soaked deliveries, and nothing outside" do
    expect(check(least)).to eq([])
    expect(check(least + 7 * 50)).to eq([])
    expect(check(least - 1)).to eq(["score_inconsistent"])
    expect(check(least + 7 * 50 + 1)).to eq(["score_inconsistent"])
  end

  it "accepts a game without deliveries" do
    none = { "level" => 1, "levelsCompleted" => 0, "flowers" => 0, "hops" => 3, "dives" => 0, "timeSeconds" => 9 }
    expect(check(0, none)).to eq([])
    expect(check(10, none)).to eq(["score_inconsistent"])
  end

  it "rejects missing or malformed stats" do
    expect(check(least, stats.except("hops"))).to eq(["invalid_stats"])
    expect(check(least, stats.merge("flowers" => "7"))).to eq(["invalid_stats"])
  end

  it "requires levels to match the flowers, and enough hops to fetch them" do
    expect(check(least, stats.merge("level" => 4))).to eq(["stats_inconsistent"])
    expect(check(least, stats.merge("levelsCompleted" => 1))).to include("stats_inconsistent")
    expect(check(least, stats.merge("hops" => 153))).to eq(["stats_inconsistent"])
  end

  it "rejects more play than the elapsed time allows" do
    expect(check(least, stats.merge("timeSeconds" => 500))).to eq(["stats_inconsistent"])
    quick = create(:game_run, game: game, started_at: 10.seconds.ago)
    expect(check(least, stats.merge("timeSeconds" => 10), quick)).to eq(["score_too_fast"])
  end
end
