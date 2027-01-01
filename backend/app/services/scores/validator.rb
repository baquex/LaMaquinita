module Scores
  # Picks the validation strategy for a game. Adding a game = add a class and one line here;
  # unknown slugs fall back to the generic checks.
  module Validator
    REGISTRY = {
      "breakout" => Validators::Breakout,
      "tetris" => Validators::Tetris,
      "pong" => Validators::Pong,
      "ajolote" => Validators::Ajolote,
      "pinatazo" => Validators::Pinatazo,
      "xolo" => Validators::Xolo
    }.freeze

    def self.call(game, run, score, stats, now: Time.current)
      (REGISTRY[game.slug] || Validators::Base).new(game, run, score, stats, now: now).call
    end
  end
end
