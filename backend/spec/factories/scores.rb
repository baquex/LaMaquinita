FactoryBot.define do
  factory :score do
    game
    game_run { association :game_run, game: game, status: "submitted" }
    player_name { "ACE" }
    score { 100 }
    achieved_at { Time.current }
    session_identifier { SecureRandom.uuid }
  end
end
