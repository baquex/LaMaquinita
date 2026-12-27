require "rails_helper"

RSpec.describe Score do
  it "validates name and score" do
    expect(build(:score, player_name: "")).not_to be_valid
    expect(build(:score, player_name: "x" * 21)).not_to be_valid
    expect(build(:score, score: -1)).not_to be_valid
    expect(build(:score)).to be_valid
  end

  it "allows one score per run (DB-enforced)" do
    s = create(:score)
    dup = build(:score, game: s.game, game_run: s.game_run)
    expect(dup).not_to be_valid
    expect { dup.save!(validate: false) }.to raise_error(ActiveRecord::RecordNotUnique)
  end

  it "enforces name length and score at the database level" do
    s = build(:score, player_name: "x" * 21)
    expect { s.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid)
  end
end
