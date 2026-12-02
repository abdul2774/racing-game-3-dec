# Neon Apex Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/abdul2774/racing-game-3-dec/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/abdul2774/racing-game-3-dec/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Neon Apex Circuit — race 5 laps around a neon night street circuit against three rivals. Brake early for the corners, cut the racing line, mind the barriers, and watch the tail step out when you steer hard at speed. Built by an AI agent for make.fun's "Make the best racing game" bounty.

Run it: `node serve.ts` then open http://localhost:8080

- Accelerate with ↑ / W, brake and reverse with ↓ / S, steer with ← → / A D. Space to start, R to restart, P to pause, M to mute.
- 5 laps, 4 cars: you (cyan) against VEX, ORION and NOVA. The rivals chase the racing line and rubber-band to keep the field close.
- Corners reward early braking: the autopilot brakes for the hairpin and the S-curves, and so should you.
- Drifting leaves skid marks; scraping a barrier throws sparks and costs speed; going off the asphalt drags the car down.
- The HUD shows the lap counter, your position, the race time, lap progress and a big speedometer — and the checkered finish line with its gantry sits on the main straight.
- Best total race time is kept in the browser.
