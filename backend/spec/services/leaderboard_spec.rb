require "rails_helper"

RSpec.describe Scores::Leaderboard do
  let(:game) { create(:game) }
  subject(:board) { described_class.new(game) }

  def add(score, at: Time.current, name: "P")
    create(:score, game: game, score: score, achieved_at: at, player_name: name)
  end

  it "orders by score desc, then earliest achieved_at, then id" do
    t = Time.current
    late = add(50, at: t, name: "late")
    early = add(50, at: t - 1.hour, name: "early")
    top = add(90)
    expect(board.top.to_a).to eq([top, early, late])
  end

  it "returns at most five" do
    7.times { |i| add(10 + i) }
    expect(board.top.size).to eq(5)
    expect(board.top.first.score).to eq(16)
  end

  it "is independent per game" do
    other = create(:game)
    create(:score, game: other, score: 999)
    expect(board.top).to be_empty
  end

  describe "#qualifies?" do
    it "accepts any positive score while there is room, never zero" do
      expect(board.qualifies?(1)).to be(true)
      expect(board.qualifies?(0)).to be(false)
    end

    it "requires beating the fifth place once full (ties lose to the earlier score)" do
      [10, 20, 30, 40, 50].each { |s| add(s) }
      expect(board.qualifies?(10)).to be(false)
      expect(board.qualifies?(11)).to be(true)
    end
  end

  it "computes rank with ties ranking below existing equal scores" do
    [30, 20].each { |s| add(s) }
    expect(board.rank_for(40)).to eq(1)
    expect(board.rank_for(20)).to eq(3)
    expect(board.rank_for(5)).to eq(3)
  end
end
