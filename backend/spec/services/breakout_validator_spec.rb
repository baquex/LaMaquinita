require "rails_helper"

RSpec.describe Scores::Validator do
  let(:game) { create(:game, slug: "breakout") }
  let(:run) { create(:game_run, game: game, started_at: 120.seconds.ago) }
  let(:stats) { { "level" => 1, "levelsCompleted" => 0, "bricksDestroyed" => 20, "timeSeconds" => 100 } }

  def check(score, stats = self.stats, r = run) = described_class.call(game, r, score, stats)

  it "accepts a plausible run" do
    expect(check(50)).to eq([])
  end

  it "rejects malformed input" do
    expect(check("50")).to eq(["invalid_score"])
    expect(check(-1)).to eq(["invalid_score"])
    expect(check(1.5)).to eq(["invalid_score"])
    expect(check(10, nil)).to eq(["invalid_stats"])
    expect(check(10, stats.merge("bricksDestroyed" => "20"))).to include("invalid_stats")
    expect(check(10, stats.except("level"))).to include("invalid_stats")
  end

  it "rejects scores above what the destroyed bricks could be worth" do
    expect(check(20 * 7 + 1)).to include("score_inconsistent")
    expect(check(19)).to include("score_inconsistent") # at least 1 point per brick
  end

  it "rejects absurd scores outright" do
    expect(check(10_000_000)).to include("score_too_high")
  end

  it "rejects runs that were too short" do
    fast = create(:game_run, game: game, started_at: 0.5.seconds.ago)
    expect(check(10, stats.merge("bricksDestroyed" => 5), fast)).to include("run_too_short")
  end

  it "rejects more bricks than the levels reached contain" do
    expect(check(100, stats.merge("bricksDestroyed" => 51))).to include("stats_inconsistent")
  end

  it "requires completed levels' bricks to have been destroyed" do
    s = stats.merge("level" => 2, "levelsCompleted" => 1, "bricksDestroyed" => 20)
    expect(check(30, s)).to include("stats_inconsistent")
    expect(check(100, s.merge("bricksDestroyed" => 60))).to eq([])
  end

  it "rejects impossible level/completed combinations" do
    expect(check(10, stats.merge("levelsCompleted" => 3))).to include("invalid_stats")
    expect(check(10, stats.merge("level" => 99))).to include("invalid_stats")
  end

  it "rejects playtime longer than the server saw (plus tolerance)" do
    expect(check(50, stats.merge("timeSeconds" => 500))).to include("stats_inconsistent")
  end

  it "rejects implausible brick rates" do
    quick = create(:game_run, game: game, started_at: 5.seconds.ago)
    s = stats.merge("level" => 2, "levelsCompleted" => 1, "bricksDestroyed" => 90, "timeSeconds" => 5)
    expect(check(300, s, quick)).to include("score_too_fast")
  end

  it "validates the optional power-up and combo stats" do
    expect(check(50, stats.merge("powerUpsCollected" => 3, "maxCombo" => 12))).to eq([])
    expect(check(50, stats.merge("powerUpsCollected" => 21))).to include("stats_inconsistent")
    expect(check(50, stats.merge("maxCombo" => 21))).to include("stats_inconsistent")
    expect(check(50, stats.merge("maxCombo" => -1))).to include("invalid_stats")
    expect(check(50, stats.merge("maxCombo" => "9"))).to include("invalid_stats")
  end

  it "knows the levels added in Phase 5 (10 levels, silver/explosive bricks score 3-5)" do
    s = { "level" => 10, "levelsCompleted" => 9, "bricksDestroyed" => 380, "timeSeconds" => 100 }
    long = create(:game_run, game: game, started_at: 120.seconds.ago)
    expect(check(1000, s, long)).to eq([])
    expect(check(1000, s.merge("level" => 11), long)).to include("invalid_stats")
    expect(check(1000, s.merge("bricksDestroyed" => 389), long)).to include("stats_inconsistent") # more than all 10 levels hold
  end

  it "allows per-game overrides through games.config" do
    game.update!(config: { "max_score" => 10 })
    expect(check(50)).to include("score_too_high")
  end

  it "falls back to generic checks for games without a dedicated validator" do
    other = create(:game, slug: "another-game")
    r = create(:game_run, game: other, started_at: 60.seconds.ago)
    expect(described_class.call(other, r, 5, {})).to eq([])
    expect(described_class.call(other, r, 5, "x")).to eq(["invalid_stats"])
  end
end
