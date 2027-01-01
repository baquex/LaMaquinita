require "rails_helper"

RSpec.describe Scores::Validators::Xolo do
  let(:game) { create(:game, slug: "xolo") }
  let(:run) { create(:game_run, game: game, started_at: 120.seconds.ago) }
  # One level done (201 crumbs and 4 chiles), 49 crumbs and 1 chile into the second.
  let(:stats) do
    { "level" => 2, "levelsCompleted" => 1, "crumbs" => 250, "chiles" => 5, "catsCaught" => 6, "treats" => 2, "timeSeconds" => 110 }
  end
  let(:food) { 250 * 10 + 5 * 50 }
  let(:score) { food + 5 * 200 + 400 + 2 * 100 }

  def check(score = self.score, stats = self.stats, r = run) = Scores::Validator.call(game, r, score, stats)

  it "accepts scores between the least and most the cats and treats could be worth" do
    most = food + 3000 + 200 + 400 + 2 * 1000
    expect(check(score)).to eq([])
    expect(check(most)).to eq([])
    expect(check(score - 1)).to eq(["score_inconsistent"])
    expect(check(most + 1)).to eq(["score_inconsistent"])
  end

  it "accepts a game where nothing was eaten" do
    expect(check(0, stats.transform_values { 0 }.merge("level" => 1, "timeSeconds" => 20))).to eq([])
  end

  it "rejects missing or malformed stats" do
    expect(check(score, stats.except("crumbs"))).to eq(["invalid_stats"])
    expect(check(score, stats.merge("chiles" => "5"))).to eq(["invalid_stats"])
  end

  it "requires the food to match the levels, and the cats and treats to match the food" do
    [{ "crumbs" => 200 }, { "crumbs" => 403 }, { "chiles" => 3 }, { "chiles" => 9 }, { "level" => 3 },
     { "crumbs" => 402, "chiles" => 8 }, { "catsCaught" => 21 }, { "treats" => 5 }].each do |change|
      expect(check(score, stats.merge(change))).to include("stats_inconsistent"), change.inspect
    end
  end

  it "stays quick with absurd levels" do
    expect(check(score, stats.merge("level" => 900_001, "levelsCompleted" => 900_000))).to include("stats_inconsistent")
  end

  it "rejects more play than the elapsed time allows" do
    expect(check(score, stats.merge("timeSeconds" => 500))).to eq(["stats_inconsistent"])
    quick = create(:game_run, game: game, started_at: 10.seconds.ago)
    expect(check(score, stats.merge("timeSeconds" => 9), quick)).to eq(["score_too_fast"])
  end
end
