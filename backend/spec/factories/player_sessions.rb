FactoryBot.define do
  factory :player_session do
    sequence(:token_digest) { |n| Digest::SHA256.hexdigest("token-#{n}") }
  end
end
