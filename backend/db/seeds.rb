# Idempotent: safe to run repeatedly. Only Breakout is playable initially.
games = [
  { slug: "breakout",       name: "Breakout",       status: "available",
    description: "Smash the bricks with your paddle and ball." },
  { slug: "tetris",         name: "Tetris",         status: "coming_soon",
    description: "Stack falling blocks and clear lines." },
  { slug: "pong",           name: "Pong",           status: "coming_soon",
    description: "The original arcade duel." },
  { slug: "frogger",        name: "Frogger",        status: "coming_soon",
    description: "Cross the road and the river." },
  { slug: "space-invaders", name: "Space Invaders", status: "coming_soon",
    description: "Defend Earth from the alien armada." },
  { slug: "pac-man",        name: "Pac-Man",        status: "coming_soon",
    description: "Eat the dots, avoid the ghosts." }
]

games.each_with_index do |attrs, i|
  game = Game.find_or_initialize_by(slug: attrs[:slug])
  game.assign_attributes(attrs.merge(position: i, thumbnail_url: "/thumbnails/#{attrs[:slug]}.svg"))
  game.save!
end
