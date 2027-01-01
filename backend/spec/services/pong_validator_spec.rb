require "rails_helper"

RSpec.describe Scores::Validators::Pong do
  let(:game) { create(:game, slug: "pong") }
  let(:run) { create(:game_run, game: game, started_at: 200.seconds.ago) }
  let(:stats) { { "pointsWon" => 11, "pointsLost" => 7, "returns" => 60, "longestRally" => 9, "timeSeconds" => 190 } }
  let(:score) { 60 * 10 + 11 * 100 + 4 * 100 }

  def check(score = self.score, stats = self.stats, r = run) = Scores::Validator.call(game, r, score, stats)

  it "accepts a won match" do
    expect(check).to eq([])
  end

  it "accepts a lost match, which has no bonus" do
    lost = stats.merge("pointsWon" => 8, "pointsLost" => 11)
    expect(check(60 * 10 + 8 * 100, lost)).to eq([])
    expect(check(60 * 10 + 8 * 100 + 300, lost)).to eq(["score_inconsistent"])
  end

  it "requires exactly the score the stats add up to" do
    expect(check(score + 1)).to eq(["score_inconsistent"])
    expect(check(score - 1)).to eq(["score_inconsistent"])
  end

  it "rejects missing or malformed stats" do
    expect(check(score, stats.except("returns"))).to eq(["invalid_stats"])
    expect(check(score, stats.merge("pointsWon" => "11"))).to eq(["invalid_stats"])
  end

  it "rejects impossible match results" do
    expect(check(score, stats.merge("pointsWon" => 12))).to include("stats_inconsistent")
    expect(check(score, stats.merge("pointsLost" => 11))).to include("stats_inconsistent")
  end

  it "rejects a longest rally that doesn't fit the returns" do
    expect(check(score, stats.merge("longestRally" => 61))).to include("stats_inconsistent")
    expect(check(score, stats.merge("longestRally" => 3))).to include("stats_inconsistent")
  end

  it "rejects more play than the elapsed time allows" do
    expect(check(score, stats.merge("timeSeconds" => 500))).to include("stats_inconsistent")
    quick = create(:game_run, game: game, started_at: 30.seconds.ago)
    expect(check(score, stats.merge("timeSeconds" => 30), quick)).to eq(["score_too_fast"])
  end
end
