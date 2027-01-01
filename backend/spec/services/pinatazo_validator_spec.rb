require "rails_helper"

RSpec.describe Scores::Validators::Pinatazo do
  let(:game) { create(:game, slug: "pinatazo") }
  let(:run) { create(:game_run, game: game, started_at: 120.seconds.ago) }
  # Waves of 6 and 8 done (14), 4 broken in the third.
  let(:stats) { { "level" => 3, "levelsCompleted" => 2, "broken" => 18, "candies" => 30, "bestStreak" => 12, "timeSeconds" => 110 } }
  let(:bonus) { 200 * (1 + 2) }

  def check(score = 1500, stats = self.stats, r = run) = Scores::Validator.call(game, r, score, stats)

  it "accepts scores between the least and most the piñatas and candy could be worth" do
    least = 18 * 20 + 30 * 10 + bonus
    most = 18 * 60 + 30 * 50 + bonus
    expect(check(least)).to eq([])
    expect(check(most)).to eq([])
    expect(check(least - 1)).to eq(["score_inconsistent"])
    expect(check(most + 1)).to eq(["score_inconsistent"])
  end

  it "accepts a game where nothing was broken" do
    none = { "level" => 1, "levelsCompleted" => 0, "broken" => 0, "candies" => 0, "bestStreak" => 0, "timeSeconds" => 30 }
    expect(check(0, none)).to eq([])
  end

  it "rejects missing or malformed stats" do
    expect(check(1500, stats.except("broken"))).to eq(["invalid_stats"])
    expect(check(1500, stats.merge("candies" => "30"))).to eq(["invalid_stats"])
  end

  it "requires the piñatas to match the waves, allowing for the ones that cost a life" do
    expect(check(1500, stats.merge("broken" => 11))).to eq([])
    expect(check(1500, stats.merge("broken" => 10))).to include("stats_inconsistent")
    expect(check(1500, stats.merge("broken" => 24))).to eq([])
    expect(check(1500, stats.merge("broken" => 25))).to include("stats_inconsistent")
    expect(check(1500, stats.merge("level" => 4))).to eq(["stats_inconsistent"])
  end

  it "stays quick with absurd levels" do
    expect(check(1500, stats.merge("level" => 900_001, "levelsCompleted" => 900_000))).to eq(["stats_inconsistent"])
  end

  it "limits candy to what the piñatas held, and the streak to the candy" do
    expect(check(1500, stats.merge("candies" => 73))).to include("stats_inconsistent")
    expect(check(1500, stats.merge("bestStreak" => 31))).to eq(["stats_inconsistent"])
  end

  it "rejects more play than the elapsed time allows" do
    expect(check(1500, stats.merge("timeSeconds" => 500))).to eq(["stats_inconsistent"])
    quick = create(:game_run, game: game, started_at: 2.5.seconds.ago)
    s = { "level" => 5, "levelsCompleted" => 4, "broken" => 36, "candies" => 0, "bestStreak" => 0, "timeSeconds" => 2 }
    expect(check(36 * 20 + 200 * 10, s, quick)).to eq(["score_too_fast"])
  end
end
