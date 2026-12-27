FactoryBot.define do
  factory :game_run do
    game
    player_session
    started_at { 2.minutes.ago }
    status { "started" }
  end
end
