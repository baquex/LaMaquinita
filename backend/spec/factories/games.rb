FactoryBot.define do
  factory :game do
    sequence(:slug) { |n| "game-#{n}" }
    sequence(:name) { |n| "Game #{n}" }
    status { "available" }
  end
end
