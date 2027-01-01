require "rails_helper"

RSpec.describe Scores::Validators::Tetris do
  let(:game) { create(:game, slug: "tetris") }
  let(:run) { create(:game_run, game: game, started_at: 120.seconds.ago) }
  # 30 pieces = 120 blocks; 8 lines removed 80 of them, 40 are left on the board.
  let(:stats) { { "level" => 1, "lines" => 8, "tetrises" => 1, "pieces" => 30, "timeSeconds" => 100 } }

  def check(score, stats = self.stats, r = run) = Scores::Validator.call(game, r, score, stats)

  it "accepts a plausible run" do
    expect(check(1500)).to eq([])
  end

  it "accepts a game that ended without clearing a line" do
    expect(check(0, stats.merge("lines" => 0, "tetrises" => 0, "pieces" => 12))).to eq([])
  end

  it "rejects missing or malformed stats" do
    expect(check(1500, stats.except("pieces"))).to eq(["invalid_stats"])
    expect(check(1500, stats.merge("lines" => "8"))).to eq(["invalid_stats"])
    expect(check(1500, stats.merge("lines" => -1))).to eq(["invalid_stats"])
  end

  it "bounds the score by what the lines and drops could be worth" do
    most = 8 * 200 + 31 * 40
    expect(check(most)).to eq([])
    expect(check(most + 1)).to include("score_inconsistent")
    expect(check(800)).to eq([])
    expect(check(799)).to include("score_inconsistent")
  end

  it "multiplies line points by the level they were cleared in" do
    s = { "level" => 3, "lines" => 24, "tetrises" => 6, "pieces" => 70, "timeSeconds" => 100 }
    most = 200 * (10 * 1 + 10 * 2 + 4 * 3) + 71 * 40
    expect(check(most, s)).to eq([])
    expect(check(most + 1, s)).to include("score_inconsistent")
  end

  it "keeps the multiplier at the maximum level in long games" do
    long = create(:game_run, game: game, started_at: 1.hour.ago)
    s = { "level" => 15, "lines" => 200, "tetrises" => 50, "pieces" => 510, "timeSeconds" => 3000 }
    most = 200 * (10 * (1..14).sum + 60 * 15) + 511 * 40
    expect(check(most, s, long)).to eq([])
    expect(check(most + 1, s, long)).to include("score_inconsistent")
    expect(check(most, s.merge("level" => 16), long)).to include("stats_inconsistent")
  end

  it "requires the level to match the lines" do
    expect(check(1500, stats.merge("level" => 2))).to include("stats_inconsistent")
  end

  it "requires enough pieces for the lines, and no more than the board can hold" do
    expect(check(1500, stats.merge("pieces" => 19))).to include("stats_inconsistent")
    expect(check(1500, stats.merge("pieces" => 81))).to include("stats_inconsistent")
  end

  it "rejects more four-line clears than the lines allow" do
    expect(check(1500, stats.merge("tetrises" => 3))).to include("stats_inconsistent")
  end

  it "rejects playtime longer than the server saw, and implausibly fast play" do
    expect(check(1500, stats.merge("timeSeconds" => 500))).to include("stats_inconsistent")
    quick = create(:game_run, game: game, started_at: 3.seconds.ago)
    s = { "level" => 2, "lines" => 15, "tetrises" => 0, "pieces" => 60, "timeSeconds" => 3 }
    expect(check(3000, s, quick)).to include("score_too_fast")
  end
end
