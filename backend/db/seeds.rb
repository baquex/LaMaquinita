# Idempotent: safe to run repeatedly. Games without a playable version are "coming_soon".
games = [
  { slug: "breakout",       name: "Breakout",       status: "available",
    description: "Smash the bricks with your paddle and ball." },
  { slug: "tetris",         name: "Tetris",         status: "available",
    description: "Stack falling blocks and clear lines." },
  { slug: "pong",           name: "Pong",           status: "available",
    description: "The original arcade duel." },
  { slug: "ajolote",        name: "Ajolote",        status: "available",
    description: "Carry marigolds home across busy streets and canals." },
  { slug: "pinatazo",       name: "Piñatazo",       status: "available",
    description: "Break the piñatas before they land on your roof, and catch the candy." },
  { slug: "xolo",           name: "Xolo",           status: "available",
    description: "Eat every crumb in the night market while four cats hunt you. Bite a chile and hunt them!" }
]

# Databases seeded before these games existed have placeholders in their place; reuse those rows.
{ "frogger" => "ajolote", "space-invaders" => "pinatazo", "pac-man" => "xolo" }.each do |placeholder, slug|
  Game.where(slug: placeholder).update_all(slug: slug) unless Game.exists?(slug: slug)
end

games.each_with_index do |attrs, i|
  game = Game.find_or_initialize_by(slug: attrs[:slug])
  game.assign_attributes(attrs.merge(position: i, thumbnail_url: "/thumbnails/#{attrs[:slug]}.svg"))
  game.save!
end
