// Krazo Media camera guide: venues, camera layouts and calls for each sport.
// Diagram coordinates use a 1000 x 640 canvas. Top band = bleachers (camera side),
// bottom band = benches and the scorer's table.
//
// Each sport has:
//   layouts[count] = [{ id, name, why, cams: [role, ...] }]   (camera numbers follow this order)
//   roles[role]    = the camera job: label, type, pos, fov, where, covers, framing, tips
//   situations     = [{ id, label, ball, aim: { role: [x, y] }, now: { role: "what to do" } }]
//   shots          = shot list rows; {cams} in text is replaced with camera numbers

const HOOP_L = [98, 324], HOOP_R = [902, 324];

export const SPORTS = {
  basketball: {
    name: "Basketball",
    icon: "🏀",
    venue: "Ozark High School gym",
    intro: "Ozark attacks the right basket in this diagram. Everything flips at halftime. Rule of 180: every camera stays on the bleacher side of the dashed line.",
    axis: 324,
    labels: [["BLEACHERS · CAMERA SIDE", 180, 30], ["HOME BENCH", 250, 612], ["TABLE", 500, 612], ["AWAY BENCH", 750, 612]],
    layouts: {
      2: [
        { id: "2a", name: "Game + baseline", why: "One wide shot to live on, and one handheld under Ozark's basket for drives, finishes and reactions.", cams: ["game", "hh1"] },
        { id: "2b", name: "Game + roaming handheld", why: "The floor camera roams the bleacher-side sideline for faces, benches and replays instead of sitting under a basket.", cams: ["game", "flex"] },
      ],
      3: [
        { id: "3a", name: "Game + two baselines (our standard)", why: "Our usual 3: Cam 1 up top and a handheld under each basket, in the space cheer leaves clear.", cams: ["game", "hh1", "hh2"] },
        { id: "3b", name: "Game, tight, one baseline", why: "When you'd rather have the high tight than a second floor camera.", cams: ["game", "tight", "hh1"] },
      ],
      4: [
        { id: "4a", name: "Standard 3 + high tight", why: "Our 4th camera when we have people: the high tight next to Cam 1, on the ball handler.", cams: ["game", "hh1", "hh2", "tight"] },
        { id: "4b", name: "Standard 3 + high corner", why: "Instead of the tight, a high corner camera for reverse replays and the student section.", cams: ["game", "hh1", "hh2", "slash"] },
      ],
    },
    roles: {
      game: {
        label: "Main game camera", type: "elevated", pos: [500, 46], fov: 44,
        where: "Center court, high in the bleachers. Row 8 or higher so standing fans and cheer don't block the near sideline.",
        covers: "Every possession. This is the shot the broadcast lives on.",
        framing: "Half court plus a little: all 10 players, the ball, and both the 3-point line and the basket on the attacking end.",
        tips: [
          "Lead the play. Leave more room in front of the ball than behind it.",
          "On a fast break, widen and pan smoothly. Never whip.",
          "Free throws: frame the shooter, the lane and the basket. Hold still.",
          "If the director is on you, don't zoom in and out. Small, slow moves only.",
        ],
      },
      tight: {
        label: "Tight camera", type: "elevated", pos: [560, 46], fov: 16,
        where: "Up top, right next to Cam 1.",
        covers: "The ball handler during play. After the play: the shooter, the hero, the coach.",
        framing: "Waist up on the player with the ball. Head room, and lead room in the direction they face.",
        tips: [
          "Follow the ball, not the play. Cam 1 has the play.",
          "When a shot goes up, stay on the shooter. That's the reaction shot and the replay.",
          "Dead ball: find the hero, then the coach, then the bench.",
          "Free throws: tight on the shooter's face before the shot.",
        ],
      },
      hh1: {
        label: "Baseline handheld (offense)", type: "handheld", pos: [972, 300], fov: 30, aimDefault: HOOP_R,
        where: "Under Ozark's offensive basket, in the gap cheer leaves clear. Stay on the bleacher side of the basket (rule of 180). Switch ends at halftime.",
        covers: "Drives, post moves, rebounds and finishes at your basket. Celebrations coming back up the floor.",
        framing: "Player and the rim in the same shot on drives. Medium shot for reactions.",
        tips: [
          "Stay out of the lane and off the court. Refs will move you.",
          "Kneel or sit so fans and cheer behind you can see. Keep your feet off the baseline.",
          "Don't drift to the bench side of the basket. That crosses the 180 line and flips left and right.",
          "Made basket: stay on the scorer as they run back. That's the money shot.",
          "When the ball goes to the other end, grab the bench or crowd.",
        ],
      },
      hh2: {
        label: "Baseline handheld (defense)", type: "handheld", pos: [28, 300], fov: 30, aimDefault: HOOP_L,
        where: "Under the other basket, in cheer's gap, on the bleacher side of the basket. Switch ends at halftime.",
        covers: "Ozark's defense: blocks, steals, charges. Fast breaks coming toward you.",
        framing: "Same as the other baseline: player and rim together, medium for reactions.",
        tips: [
          "A steal turns into a fast break right at you. Stay ready and stay wide.",
          "Blocks and charges are your replays. Hold the shot after the whistle.",
          "When the ball goes to the other end, grab the student section.",
        ],
      },
      flex: {
        label: "Roaming handheld", type: "handheld", pos: [380, 98], fov: 32,
        where: "Floor, on the bleacher-side sideline (same side as Cam 1). Move along it when it's safe.",
        covers: "Faces: shooters, coaches, the bench, the student section. Replays from the floor.",
        framing: "Medium and tight shots. Let Cam 1 do wide.",
        tips: [
          "You are the only close-up. Hunt for emotion: the bench after a 3, the coach in a timeout.",
          "Never walk in front of the table or the benches during play.",
          "Before the game: starting lineup intros, warmups, student section.",
        ],
      },
      slash: {
        label: "High corner camera", type: "elevated", pos: [930, 40], fov: 28,
        where: "Top corner of the bleachers, on the end Ozark attacks in the first half.",
        covers: "Reverse angle replays, the far bench, plays at the far basket.",
        framing: "Medium wide on the action. Tighten on the shooter after the shot.",
        tips: [
          "You never fight cheer. You're the safe replay angle.",
          "Best shot of the night: the student section from above.",
          "Halftime: stay put. You don't switch ends.",
        ],
      },
    },
    situations: [
      {
        id: "half", label: "Half-court offense", ball: [790, 270],
        aim: { game: [760, 324], tight: [790, 270], hh1: [790, 290], hh2: [600, 324], flex: [790, 270], slash: [790, 290] },
        now: {
          game: "Attacking half, all 10 players. Basket on the edge of frame.",
          tight: "Waist up on the ball handler. Stay with the ball.",
          hh1: "Ready on drives and the post. Rim in frame.",
          hh2: "Wide down court at the play, or the bench if it's slow.",
          flex: "Medium on the ball. Ready for the shooter's reaction.",
          slash: "Medium wide on the play from the corner.",
        },
      },
      {
        id: "break", label: "Fast break", ball: [610, 300],
        aim: { game: [650, 324], tight: [610, 300], hh1: [700, 310], hh2: [610, 300], flex: [640, 300], slash: [700, 310] },
        now: {
          game: "Widen and pan smoothly ahead of the ball.",
          tight: "Stay with the ball handler. Don't lose them.",
          hh1: "It's coming at you. Wide, rim in frame, hold for the finish.",
          hh2: "Get the steal or rebound that started it, then the bench.",
          flex: "Follow the ball handler. Ready for the finish.",
          slash: "Coming toward you. Wide enough for the finish.",
        },
      },
      {
        id: "ft", label: "Free throws", ball: [762, 324],
        aim: { game: [800, 324], tight: [762, 324], hh1: [762, 324], hh2: [270, 570], flex: [762, 324], slash: [780, 324] },
        now: {
          game: "Shooter, lane and basket. Locked still.",
          tight: "Tight on the shooter's face.",
          hh1: "Straight on to the shooter, through the lane.",
          hh2: "Home bench reaction, then student section.",
          flex: "Shooter close-up from the side, then the bench reaction.",
          slash: "Reverse angle on the shooter.",
        },
      },
      {
        id: "score", label: "Big basket", ball: HOOP_R,
        aim: { game: [700, 324], tight: [870, 330], hh1: [880, 330], hh2: [250, 570], flex: [250, 570], slash: [880, 330] },
        now: {
          game: "Stay wide as they run back. Don't chase the celebration.",
          tight: "Stay on the scorer as they run back. Hold it.",
          hh1: "Stay on the scorer. This is the replay angle.",
          hh2: "Bench and student section reaction.",
          flex: "Bench or student section going nuts.",
          slash: "Reverse replay of the shot.",
        },
      },
      {
        id: "timeout", label: "Timeout", ball: null,
        aim: { game: [500, 324], tight: [250, 590], hh1: [250, 590], hh2: [750, 590], flex: [250, 590], slash: [500, 90] },
        now: {
          game: "Wide of the gym. Usually off air.",
          tight: "Home huddle from above, then the coach.",
          hh1: "Home huddle. Don't step into it.",
          hh2: "Away huddle, then cheer or the student section.",
          flex: "Home huddle, coach's face, then cheer.",
          slash: "Student section from above.",
        },
      },
      {
        id: "dead", label: "Halftime / breaks", ball: null,
        aim: { game: [500, 324], tight: [500, 90], hh1: [500, 90], hh2: [500, 90], flex: [500, 90], slash: [500, 90] },
        now: {
          game: "Wide shot for graphics and halftime stats.",
          tight: "Crowd shots, cheer routine, band.",
          hh1: "Switch ends now. Then crowd and cheer shots.",
          hh2: "Switch ends now. Then crowd and cheer shots.",
          flex: "Cheer routine, student section, anything with energy.",
          slash: "Student section and cheer from above. You don't switch ends.",
        },
      },
    ],
    // "Right now" when the ball is dragged: orders by where the ball is.
    nowFor(b) {
      const d = (h) => Math.hypot(b[0] - h[0], b[1] - h[1]);
      if (d(HOOP_R) < 240) return {
        game: "Attacking half, all 10 players. Basket on the edge of frame.", tight: "Waist up on the ball handler.",
        hh1: "It's at your basket. Rim in frame, ready for the drive or the finish.", hh2: "Wide down court at the play, or the bench if it's slow.",
        flex: "Medium on the ball. Ready for the shooter's reaction.", slash: "Medium wide on the play from the corner.",
      };
      if (d(HOOP_L) < 240) return {
        game: "Other half, all 10 players. Basket on the edge of frame.", tight: "Waist up on the ball handler.",
        hh1: "It's at the other end. Bench or student section, ready if it breaks back.", hh2: "It's at your basket. Rim in frame: blocks, steals, rebounds.",
        flex: "Medium on the ball.", slash: "Wide on the far end. Reverse replay ready.",
      };
      const right = b[0] >= 500;
      return {
        game: "Transition: widen and pan smoothly ahead of the ball.", tight: "Stay with the ball handler.",
        hh1: right ? "Coming your way. Stay wide, rim in frame." : "Going away. Hold wide, or grab the bench.",
        hh2: right ? "Going away. Hold wide, or grab the bench." : "Coming your way. Stay wide, rim in frame.",
        flex: "Follow the ball handler.", slash: right ? "Coming toward you. Wide enough for the finish." : "Wide, ready for a reverse replay.",
      };
    },
    shots: [
      ["Ball in play", "{game}", "All 10 players, attacking half", "{tight} on the ball handler. Floor cameras ready at their basket"],
      ["Shot goes up", "{game}", "Stay wide until it drops", "{tight} on the shooter for the reaction"],
      ["Made basket", "{tight} or {hh1}", "The scorer running back", "Bench and crowd from the other floor camera"],
      ["Replay", "{hh1}, {slash} or {tight}", "Best angle on the play", "Back to {game} before the inbound"],
      ["Free throws", "{tight}", "Shooter's face, then {game} for the shot", "Bench reaction from the floor"],
    ],
    situ: [
      ["Fast break", "Cam 1 widens. The floor camera it's coming toward stays wide with the rim in frame."],
      ["Foul or whistle", "Tight on the official's call, then the player. Replays if it's close."],
      ["Last-second shot", "Everyone holds wide until the horn. Then the celebration, as long as the director wants it."],
      ["Starting lineups", "Floor cameras on each player as they're announced. Elevated on the team huddle."],
    ],
    director: [
      "Live on Cam 1 during play. Cut to tight shots only on dead balls.",
      "Replay big plays during free throws and timeouts, then get back before the inbound.",
      "Scorebug up during play. Out for timeouts and halftime.",
      "Cheer is part of the show. Use them during timeouts, not instead of the game.",
    ],
    cheer: {
      title: "Working around cheer",
      default: "baseline",
      zones: {
        baseline: { label: "Baselines (under the basket clear)", rects: [[0, 92, 56, 150], [0, 408, 56, 150], [944, 92, 56, 150], [944, 408, 56, 150]] },
        far: { label: "Far sideline (in front of the bleachers)", rects: [[260, 74, 480, 14]] },
        corners: { label: "Bench-side corners", rects: [[60, 566, 130, 20], [810, 566, 130, 20]] },
      },
      general: [
        "Our cheer sits on the baselines but leaves the area under each basket clear. That gap is where the baseline cameras go. If it's ever filled, the producer talks to the cheer coach before warmups.",
        "Never argue with cheer during the game. Tell the director. The producer talks to the coach at the next break.",
        "They stand for free throws, timeouts and big plays. Know which cameras they block and switch before it happens.",
        "Cheer is good TV. Shoot the timeout routines and stunts as cutaways.",
      ],
      byZone: {
        baseline: {
          hh1: "Your spot is the gap under the basket. Stay in it, stay low, and don't drift into cheer's line.",
          hh2: "Same: the gap under the basket. When cheer stands, they're beside you, not in front of you.",
          flex: "Avoid the baselines. Work the bleacher-side sideline.",
          game: "No problem up top. You're the safe shot when they stand.",
          tight: "You're the backup when the floor cameras are blocked.",
          slash: "No problem from the corner. Great angle on their routines.",
        },
        far: {
          game: "Go higher in the bleachers. When they stand, the near edge of the court disappears. Frame a bit tighter.",
          tight: "Same as Cam 1: get high, tighter frames when they stand.",
          hh1: "No conflict. Shoot their routines during timeouts from the baseline.",
          hh2: "No conflict. Their routines are your timeout shot.",
          flex: "No conflict. They're your timeout shot.",
          slash: "From the corner you look past them. Stay high.",
        },
        corners: {
          hh1: "Stay at the lane side of the baseline, away from the corner they sit in.",
          hh2: "Same: stay closer to the lane than the corner.",
          flex: "Your usual corners are taken. Work from the table end of the bench, or move to the baselines.",
          game: "No conflict.",
          tight: "No conflict.",
          slash: "No conflict.",
        },
      },
    },
  },

  volleyball: {
    name: "Volleyball",
    icon: "🏐",
    venue: "Ozark High School gym",
    intro: "Elevated cameras sit in the bleachers across from the benches. The net runs top to bottom in the middle. Rule of 180: every camera stays on the bleacher side of the dashed line.",
    axis: 324,
    labels: [["BLEACHERS · CAMERA SIDE", 180, 30], ["AWAY BENCH", 270, 612], ["TABLE", 500, 612], ["HOME BENCH", 730, 612]],
    layouts: {
      2: [
        { id: "2a", name: "Game + handheld", why: "One shot to live on, one floor camera for the hero after every point.", cams: ["game", "flex"] },
        { id: "2b", name: "Game + end line", why: "Use when nobody can roam. The end line camera gets the far court hero and servers.", cams: ["game", "endline"] },
      ],
      3: [
        { id: "3a", name: "Game + two sidelines", why: "Standard 3. A floor camera owns each half of the court.", cams: ["game", "sideL", "sideR"] },
        { id: "3b", name: "Game, slash, end line", why: "Better servers and far-court heroes. Good when the floor is crowded.", cams: ["game", "slash", "endline"] },
      ],
      4: [
        { id: "4a", name: "Game, two sidelines, end line", why: "Full show. Sidelines for the near court, end line for servers and the far court.", cams: ["game", "sideL", "sideR", "endline"] },
        { id: "4b", name: "Game, sideline, slash, end line", why: "Two far-court angles. Great servers and replays.", cams: ["game", "sideL", "slash", "endline"] },
      ],
    },
    roles: {
      game: {
        label: "Main game camera", type: "elevated", pos: [500, 46], fov: 50,
        where: "Center court, high in the bleachers.",
        covers: "Every rally. This is the shot the broadcast lives on.",
        framing: "No tighter than ¾ court. Both 3-meter lines in frame, and always the server.",
        tips: [
          "Keep panning to a minimum. Too much movement makes viewers dizzy.",
          "Widen for a big dig in the back row, then return to normal framing.",
          "Always have the server, even the ones who start way behind the end line.",
        ],
      },
      sideL: {
        label: "Left sideline camera", type: "floor", half: "L", aimDefault: [320, 330], pos: [330, 100], fov: 36,
        where: "Bleacher-side sideline (same side as Cam 1) at the left 10-foot line. Tripod or handheld.",
        covers: "Your half of the court during play. Your half up to the 3-meter line on the other side during dead balls.",
        framing: "Medium. After two touches, tighten on the front row hitter about to swing.",
        tips: ["Own the dig. If a back row player makes a crazy play, stay tight on them.", "Never miss a ball going out on your half.", "Timeouts: the huddle on your side."],
      },
      sideR: {
        label: "Right sideline camera", type: "floor", half: "R", aimDefault: [680, 330], pos: [670, 100], fov: 36,
        where: "Bleacher-side sideline (same side as Cam 1) at the right 10-foot line. Tripod or handheld.",
        covers: "Your half of the court during play. Your half up to the 3-meter line on the other side during dead balls.",
        framing: "Medium. After two touches, tighten on the front row hitter about to swing.",
        tips: ["Own the dig on your half.", "Never miss a ball going out on your half.", "Timeouts: the huddle on your side."],
      },
      slash: {
        label: "Slash camera", type: "elevated", pos: [70, 60], fov: 34,
        where: "High in the left corner of the bleachers.",
        covers: "Players and the team on the far (right) court. The hero after the play.",
        framing: "¾ court with both 3-meter lines and both antennas. Tilt and pan with that framing.",
        tips: ["Always be able to shoot the server on the far court.", "Don't get too tight. Volleyball is too fast.", "Listen to the announcers for the hero."],
      },
      endline: {
        label: "End line camera", type: "floor", pos: [972, 296], fov: 34,
        where: "Behind the right end line, just on the bleacher side of center, well back from the server.",
        covers: "The far (left) court and the hero. Servers. Interviews after the match.",
        framing: "¾ court with both 3-meter lines and both antennas. When in doubt, wider.",
        tips: ["Keep an antenna in frame and room on the sidelines.", "Don't get too tight.", "Move when a server needs the space. They have the right of way."],
      },
      flex: {
        label: "Roaming handheld", type: "handheld", pos: [500, 100], fov: 36,
        where: "Bleacher-side sideline. Move along it, never on the court.",
        covers: "The hero after every point, huddles, servers' faces, the student section.",
        framing: "Medium and tight. Let Cam 1 do wide.",
        tips: ["After the point, find the hero first. Listen to the announcers.", "Servers: tight on the face before the toss.", "Stay out of the way of line judges."],
      },
    },
    situations: [
      { id: "serve", label: "Serve", ball: [940, 360],
        aim: { game: [560, 324], sideL: [360, 330], sideR: [940, 360], slash: [940, 360], endline: [120, 324], flex: [940, 360] },
        now: { game: "¾ court with the server in frame.", sideL: "Your half, ready for the receive.", sideR: "Server, then your half.", slash: "Tight on the server before the toss.", endline: "Far court, ready for the receive.", flex: "Server's face before the toss." } },
      { id: "rally", label: "Rally", ball: [330, 300],
        aim: { game: [500, 324], sideL: [330, 300], sideR: [640, 324], slash: [700, 324], endline: [330, 300], flex: [330, 300] },
        now: { game: "¾ court, both 3-meter lines. Minimal panning.", sideL: "Ball on your half. Tighten on the hitter after two touches.", sideR: "Your half. Ready for it to come back.", slash: "¾ court, both antennas. Follow with that framing.", endline: "Far court in play. Stay wide.", flex: "Medium on the ball side." } },
      { id: "point", label: "Point scored", ball: [300, 260],
        aim: { game: [500, 324], sideL: [300, 260], sideR: [730, 590], slash: [300, 260], endline: [300, 260], flex: [300, 260] },
        now: { game: "Hold wide for a beat, then the director cuts away.", sideL: "The hero on your half. Tight.", sideR: "Bench reaction.", slash: "The hero, if they're on the far court.", endline: "The hero on the far court.", flex: "Find the hero. Tight." } },
      { id: "out", label: "Ball out", ball: [120, 560],
        aim: { game: [300, 400], sideL: [120, 560], sideR: [640, 324], slash: [120, 560], endline: [120, 560], flex: [120, 560] },
        now: { game: "Widen to show where it landed.", sideL: "It's on your side. Never miss this.", sideR: "Hold your half.", slash: "Line call, then the official.", endline: "Show the line if you can.", flex: "Line judge's flag, then the player." } },
      { id: "timeout", label: "Timeout", ball: null,
        aim: { game: [500, 324], sideL: [270, 590], sideR: [730, 590], slash: [500, 90], endline: [730, 590], flex: [730, 590] },
        now: { game: "Wide. Usually off air.", sideL: "Away huddle.", sideR: "Home huddle.", slash: "Student section.", endline: "Home huddle from the end.", flex: "Home huddle, then crowd." } },
    ],
    nowFor(b) {
      const L = b[0] < 500;
      return {
        game: "¾ court, both 3-meter lines. Minimal panning.",
        sideL: L ? "Ball on your half. Tighten on the hitter after two touches." : "Your half. Ready for it to come back.",
        sideR: L ? "Your half. Ready for it to come back." : "Ball on your half. Tighten on the hitter after two touches.",
        slash: L ? "Ball's on the near court. Stay wide, ready for the return." : "Ball's on your far court: ¾ court, both antennas.",
        endline: L ? "Ball's on your far court: ¾ court, both antennas." : "Ball's on the near court. Hold wide for the return.",
        flex: L ? "Medium on the left half." : "Medium on the right half.",
      };
    },
    shots: [
      ["Before the serve", "{slash}, {endline} or {flex}", "The server", "{game} has the server in frame"],
      ["Serve to end of rally", "{game}", "¾ court, both 3-meter lines", "Floor cameras on their half or the far court"],
      ["Point scored", "{sideL}, {sideR}, {endline} or {flex}", "The hero", "Listen to the announcers"],
      ["Replay", "Any floor camera", "Best angle on the kill, dig or block", "Back before the next serve"],
    ],
    situ: [
      ["Big dig", "Cam 1 widens. The closest floor camera stays tight on that player."],
      ["Substitution", "A floor camera catches the sub at the table with their hand up."],
      ["Set point / match point", "Tight on the server and the bench. Hold the celebration after the last point."],
    ],
    director: [
      "Never cut in the middle of a rally.",
      "Show heroes and the occasional goat. Replay as many points as you can.",
      "Scorebug up during play, out for timeouts and between sets.",
    ],
  },

  wrestling: {
    name: "Wrestling",
    icon: "🤼",
    venue: "Ozark High School gym",
    intro: "Pick how many mats are running. Elevated cameras shoot from the south mezzanine, above the chair-back seats and the table. The north bleachers stay closed for wrestling; fans watch from the mezzanine. Rule of 180: cameras on the action stay on the south side of the dashed line.",
    multiMat: true,
    axis: 330,
    labels: [["SOUTH MEZZANINE · CAMERAS", 830, 30], ["HOME", 300, 612], ["TABLE", 500, 612], ["AWAY", 700, 612]],
    mat: true,
    layouts: {
      2: [
        { id: "2a", name: "Wide + mat-side handheld", why: "Wide shot to live on, handheld for faces and the hand raise.", cams: ["wide", "matA"] },
      ],
      3: [
        { id: "3a", name: "Wide + two mat-side", why: "Handhelds at the two table-side (south) corners, so one always has the wrestlers' faces.", cams: ["wide", "matA", "matB"] },
        { id: "3b", name: "Wide, mat-side, benches", why: "Swap a mat camera for coach and bench reactions.", cams: ["wide", "matA", "bench"] },
      ],
      4: [
        { id: "4a", name: "Wide, two mat-side, benches", why: "Full show on one mat.", cams: ["wide", "matA", "matB", "bench"] },
      ],
    },
    roles: {
      wide: { label: "Mat camera", type: "elevated", pos: [420, 46], fov: 40,
        where: "South mezzanine, centered on the mat.",
        covers: "The whole match. This is the shot the broadcast lives on.",
        framing: "Both wrestlers and the circle's edge closest to them. Tighter when they're in the middle, wider near the edge.",
        tips: ["Wrestlers go out of bounds. Stay wide enough to show the edge.", "Don't zoom on every scramble. Slow and steady.", "Hold for the ref's points signal."] },
      matA: { label: "Mat-side handheld", type: "handheld", pos: [580, 196], fov: 30,
        where: "Table-side (south) corner of the mat. Kneel outside the boundary.",
        covers: "Faces, hand fighting, the turn, the pin. The hand raise.",
        framing: "Medium on both wrestlers. Tight on faces between periods.",
        tips: ["Move around the corner to keep faces, not backs.", "Never step on the mat. The ref will stop the match.", "Hand raise: get it straight on."] },
      matB: { label: "Second mat-side handheld", type: "handheld", pos: [260, 196], fov: 30,
        where: "The other table-side (south) corner. Both mat cameras stay on Cam 1's side (rule of 180).",
        covers: "Whatever Cam 2 can't see: the other wrestler's face, the ref's call.",
        framing: "Medium on both wrestlers.",
        tips: ["Talk to Cam 2 so you're never both at the same corner.", "Get the ref's signal on near falls."] },
      bench: { label: "Bench camera", type: "floor", pos: [500, 592], fov: 40,
        where: "Floor by the table, covering both benches. It's across the 180 line, so it's for reactions only, never the action.",
        covers: "Coaches, teammates, the next wrestler warming up, the scoreboard.",
        framing: "Medium on the coach or bench. Wide enough for the team score after each match.",
        tips: ["Coaches yelling is great TV.", "Between matches: the next wrestler and the walkout."] },
      wide2: { label: "Mat 2 camera", type: "elevated", pos: [780, 46], fov: 36,
        where: "South mezzanine, centered on mat 2.",
        covers: "Every match on mat 2.",
        framing: "Same as Cam 1, on mat 2.", tips: ["The director cuts between mats. Always have a usable shot."] },
      matB2: { label: "Mat 2 handheld", type: "handheld", pos: [940, 196], fov: 30,
        where: "Table-side (south) corner of mat 2.",
        covers: "Faces and hand raises on mat 2.", framing: "Medium on both wrestlers.",
        tips: ["Tell the director when a pin is close. They'll switch mats."] },
    },
    situations: [
      { id: "neutral", label: "On their feet", ball: [420, 330],
        aim: { wide: [420, 330], matA: [420, 330], matB: [420, 330], bench: [300, 592], wide2: [780, 330], matB2: [780, 330] },
        now: { wide: "Both wrestlers, room for a shot.", matA: "Medium, faces.", matB: "Medium from the other corner.", bench: "Coach on the edge of the mat.", wide2: "Mat 2 match.", matB2: "Mat 2 faces." } },
      { id: "scramble", label: "Scramble / edge", ball: [500, 410],
        aim: { wide: [490, 400], matA: [500, 410], matB: [500, 410], bench: [500, 410], wide2: [780, 330], matB2: [780, 330] },
        now: { wide: "Widen. Show the edge of the circle.", matA: "It's near you. Stay wide, don't get kicked.", matB: "Wide down the mat at it.", bench: "Coach reaction.", wide2: "Hold mat 2.", matB2: "Hold mat 2." } },
      { id: "pin", label: "Near fall / pin", ball: [430, 340],
        aim: { wide: [430, 340], matA: [430, 340], matB: [430, 340], bench: [430, 340], wide2: [780, 330], matB2: [780, 330] },
        now: { wide: "Tighter. Shoulders and the ref.", matA: "Down low, the shoulders and the ref's hand.", matB: "The ref's count from the other side.", bench: "Bench on its feet.", wide2: "Mat 2. Tell the director if it's close too.", matB2: "Mat 2." } },
      { id: "result", label: "Hand raise", ball: [420, 330],
        aim: { wide: [420, 330], matA: [420, 330], matB: [420, 330], bench: [300, 592], wide2: [780, 330], matB2: [780, 330] },
        now: { wide: "Hold the hand raise.", matA: "Straight on to the winner.", matB: "The other wrestler's reaction.", bench: "Team score, then the next wrestler.", wide2: "Mat 2.", matB2: "Mat 2." } },
    ],
    shots: [
      ["Match in progress", "{wide}", "Both wrestlers, edge of the circle", "Mat-side cameras on faces"],
      ["Points scored", "{wide}", "Hold for the ref's signal", "Replay from {matA} or {matB} after the whistle"],
      ["Between periods", "{matA}", "Wrestlers' faces", "{bench} on the coach"],
      ["Match ends", "{matA}", "The hand raise", "{bench} on the team score"],
    ],
    situ: [
      ["Injury time", "Cut away from the injured wrestler. Show the bench or the score."],
      ["Forfeit", "The wrestler's hand raise and the team score."],
    ],
    director: [
      "Live on Cam 1 during action. Cut to faces only when they're still.",
      "Replays between periods and after the match.",
      "Two mats: live on the mat with the closer match. The scorebug shows the other.",
    ],
  },

  football: {
    name: "Football",
    icon: "🏈",
    venue: "Ozark Tigers stadium",
    intro: "The press box is at the top. Ozark attacks to the right.",
    labels: [["PRESS BOX", 140, 30], ["HOME SIDELINE", 860, 104], ["VISITOR SIDELINE", 500, 612]],
    axis: 324,
    field: true,
    layouts: {
      2: [
        { id: "2a", name: "Game + tight (press box)", why: "Both in the press box. Simple and safe.", cams: ["game", "tight"] },
        { id: "2b", name: "Game + sideline", why: "One wide shot and one camera on the field for emotion.", cams: ["game", "side"] },
      ],
      3: [
        { id: "3a", name: "Game, tight, sideline", why: "Standard 3.", cams: ["game", "tight", "side"] },
      ],
      4: [
        { id: "4a", name: "Game, tight, sideline, end zone", why: "Full show with an end zone replay angle.", cams: ["game", "tight", "side", "endzone"] },
        { id: "4b", name: "Game, tight, two sidelines", why: "Two field cameras for more emotion and replays.", cams: ["game", "tight", "side", "side2"] },
      ],
    },
    roles: {
      game: { label: "Main game camera", type: "elevated", pos: [500, 46], fov: 40,
        where: "Press box roof or the press box window, 50-yard line.",
        covers: "Every play.", framing: "Pre-snap: all 22 players. Run plays: tighten with the ball carrier but keep the defenders chasing.",
        tips: ["Wait for the ball. Fakes fool camera ops too.", "Passes: stay wide until the catch, then follow the receiver.", "Never lose the ball."] },
      tight: { label: "Tight camera", type: "elevated", pos: [560, 46], fov: 14,
        where: "Next to Cam 1 in the press box.",
        covers: "The quarterback pre-snap, the ball carrier, the hero after the play.",
        framing: "Waist up on the QB, then the ball.", tips: ["After the play: the hero, then the coach.", "Between plays: QB looking to the sideline."] },
      side: { label: "Sideline handheld", type: "handheld", pos: [600, 98], fov: 30,
        where: "Home sideline, ahead of the line of scrimmage. Stay behind the coaching box line.",
        covers: "Big plays coming at you, celebrations, the sideline.",
        framing: "Medium. Stay wide on plays coming toward you.", tips: ["Stay 10 yards ahead of the ball. Players come out of bounds fast.", "Touchdowns: get to the end zone celebration."] },
      side2: { label: "Second sideline handheld", type: "handheld", pos: [300, 98], fov: 30,
        where: "Home sideline, behind the line of scrimmage.",
        covers: "Coaches, the QB from behind, players coming off the field.",
        framing: "Medium.", tips: ["Coaches and players' reactions are your job.", "Stay out of the coaches' way."] },
      endzone: { label: "End zone camera", type: "elevated", pos: [972, 300], fov: 30,
        where: "Behind the end zone Ozark attacks, as high as you can get (lift or scaffold).",
        covers: "Replays: the line, holes, routes and goal line plays.", framing: "Wide on the line of scrimmage.",
        tips: ["Switch ends at halftime if you can.", "Field goals and extra points: straight on."] },
    },
    situations: [
      { id: "snap", label: "Pre-snap", ball: [620, 324],
        aim: { game: [620, 324], tight: [600, 324], side: [620, 324], side2: [300, 100], endzone: [620, 324] },
        now: { game: "All 22 players.", tight: "Waist up on the QB.", side: "Ahead of the play, ready.", side2: "Coach calling the play.", endzone: "Wide on the line of scrimmage." } },
      { id: "play", label: "Run or pass", ball: [760, 280],
        aim: { game: [720, 300], tight: [760, 280], side: [760, 300], side2: [760, 300], endzone: [760, 280] },
        now: { game: "Follow the ball. Keep defenders chasing in frame.", tight: "The ball carrier.", side: "Wide, it may come to you.", side2: "Follow from behind.", endzone: "Hold wide for the replay." } },
      { id: "td", label: "Touchdown", ball: [930, 300],
        aim: { game: [880, 324], tight: [930, 300], side: [930, 400], side2: [300, 100], endzone: [930, 300] },
        now: { game: "Stay wide on the score.", tight: "The scorer.", side: "Get to the celebration.", side2: "Sideline going nuts.", endzone: "Replay angle." } },
      { id: "kick", label: "Kickoff / punt", ball: [400, 324],
        aim: { game: [500, 324], tight: [400, 324], side: [700, 400], side2: [300, 100], endzone: [500, 324] },
        now: { game: "Wide, follow the ball in the air.", tight: "The returner.", side: "Downfield, ready for the return.", side2: "Kicker, then the sideline.", endzone: "Wide." } },
    ],
    shots: [
      ["Pre-snap", "{game}", "All 22", "{tight} on the QB"],
      ["The play", "{game}", "Follow the ball", "{side} ready if it comes their way"],
      ["After the play", "{tight} or {side}", "The hero", "Replay from {endzone} or {side}"],
    ],
    situ: [["Injury", "Cut away. Show the sideline or a wide shot."], ["Penalty", "The flag, then the official's signal."]],
    director: ["Live on Cam 1 during plays.", "Replay between plays if there's time before the snap.", "Scorebug up during play."],
  },
};

// Wrestling with 2, 3 or 4 mats running (tri duals, tournaments). One elevated camera
// per mat, plus handhelds and a roaming camera that goes where the director calls.
export function wrestlingMats(n) {
  const G = { 2: { r: 120, sq: 280, xs: [360, 640] }, 3: { r: 95, sq: 220, xs: [210, 500, 790] }, 4: { r: 80, sq: 186, xs: [158, 386, 614, 842] } }[n];
  const cy = 330, roles = {};
  G.xs.forEach((x, i) => {
    const m = i + 1, mat = [x, cy];
    roles["w" + m] = {
      label: `Mat ${m} camera`, type: "elevated", pos: [x, 46], fov: n > 2 ? 30 : 36, mat, matR: G.r,
      where: `South mezzanine, centered on mat ${m}.`, covers: `Every match on mat ${m}.`,
      framing: "Both wrestlers and the edge of the circle closest to them.",
      tips: ["The director cuts between mats. Always have a usable shot.", "Pin or near fall coming? Say it on headset so the director can switch to you."],
    };
    roles["h" + m] = {
      label: `Mat ${m} handheld`, type: "handheld", fov: 30, mat, matR: G.r,
      pos: n === 2 ? [x + (m === 1 ? -70 : 70), cy - G.sq / 2 - 12] : [x + G.sq / 2 - 14, cy - G.sq / 2 - 10],
      where: n === 2 ? `South (table-side) edge of mat ${m}, on its outer half. The mats touch, so stay off the seam between them, and the opponents' bench is at the end, so don't work around that corner.` : `Table-side (south) corner of mat ${m}. Kneel outside the boundary.`, covers: `Faces, near falls and hand raises on mat ${m}.`,
      framing: "Medium on both wrestlers. Tight on faces between periods.",
      tips: ["Never step on the mat.", "Get the hand raise straight on."],
    };
  });
  roles.roam = {
    label: "Roaming handheld", type: "handheld", pos: [n === 3 ? 355 : 500, 100], fov: 30,
    where: "Floor on the south (table) side, between the mats. Goes to whichever mat the director calls.",
    covers: "Pins, ranked wrestlers, Ozark's biggest matches, hand raises, coaches.",
    framing: "Medium on both wrestlers; tight on the hand raise.",
    tips: ["Move with the director's call, but never cross the 180 line.", "Stay off every mat and out of the officials' way."],
  };
  const L = {
    2: {
      2: [{ id: "2a", name: "One wide per mat", why: "Both mats on camera. The director cuts to the better match; the scorebug shows the other.", cams: ["w1", "w2"] }],
      3: [
        { id: "3a", name: "Wide per mat + roaming", why: "Both mats on camera, plus one handheld that goes to the big moment on either mat.", cams: ["w1", "w2", "roam"] },
        { id: "3b", name: "Featured mat gets a handheld", why: "When one mat matters more (Ozark varsity), it gets the handheld.", cams: ["w1", "h1", "w2"] },
      ],
      4: [
        { id: "4a", name: "Wide + handheld per mat", why: "Full show on both mats. Our girls/boys tri dual setup.", cams: ["w1", "h1", "w2", "h2"] },
        { id: "4b", name: "Wides, featured handheld, roaming", why: "Mat 1 gets its own handheld; the roaming camera covers mat 2's big moments.", cams: ["w1", "w2", "h1", "roam"] },
      ],
    },
    3: {
      2: [{ id: "2a", name: "Two featured mats", why: "Only two mats on camera. Put mat 3's score in the scorebug.", cams: ["w1", "w2"] }],
      3: [
        { id: "3a", name: "One wide per mat", why: "Every mat on camera. No close-ups, so the director lives on wides.", cams: ["w1", "w2", "w3"] },
        { id: "3b", name: "Two wides + roaming", why: "Two featured mats, and a handheld for the biggest moment anywhere.", cams: ["w1", "w2", "roam"] },
      ],
      4: [{ id: "4a", name: "Wide per mat + roaming", why: "Every mat on camera plus a handheld for pins and hand raises.", cams: ["w1", "w2", "w3", "roam"] }],
    },
    4: {
      2: [{ id: "2a", name: "Two featured mats", why: "Two mats on camera. Follow Ozark's wrestlers by moving the featured mats between rounds.", cams: ["w1", "w2"] }],
      3: [
        { id: "3a", name: "Three mats on camera", why: "Three wides. Mat 4 lives in the scorebug.", cams: ["w1", "w2", "w3"] },
        { id: "3b", name: "Two wides + roaming", why: "Two featured mats and a roaming handheld.", cams: ["w1", "w2", "roam"] },
      ],
      4: [{ id: "4a", name: "One wide per mat", why: "Every mat on camera.", cams: ["w1", "w2", "w3", "w4"] }],
    },
  }[n];
  const onMat = (b, R) => R.mat && Math.hypot(b[0] - R.mat[0], b[1] - R.mat[1]) <= R.matR + 30;
  const matOf = (b) => G.xs.reduce((best, x, i) => (Math.abs(b[0] - x) < Math.abs(b[0] - G.xs[best]) ? i : best), 0) + 1;
  // Two mats touching: table and camera mezzanine on the south side, Ozark's bench along the north side,
  // and the opponents sit at the two ends.
  const two = n === 2 ? {
    labels: [["SOUTH MEZZANINE · CAMERAS", 830, 30], ["NORTH · BLEACHERS CLOSED · FANS IN THE MEZZANINE", 500, 630]],
    benches: [[420, 94, 160, 24, "TABLE"], [220, 576, 560, 24, "OZARK BENCH"], [150, 210, 30, 240, "OPPONENT"], [820, 210, 30, 240, "OPPONENT"]],
  } : { labels: [] };
  return {
    ...two,
    mats: G.xs.map((x) => ({ x, y: cy, r: G.r, sq: G.sq })),
    roles, layouts: L,
    situations: [
      { id: "all", label: "Every mat wrestling", ball: [G.xs[0], cy] },
      { id: "pin", label: "Pin coming on mat 2", ball: [G.xs[1] + 20, cy + 15] },
      { id: "raise", label: "Hand raise on mat 1", ball: [G.xs[0], cy] },
    ],
    aimFor(r, R, b) { if (R.mat) return onMat(b, R) ? b : R.mat; return b; },
    nowFor(b, sitId, dragged) {
      const m = matOf(b), o = {};
      if (sitId === "all" && !dragged) {
        for (const k of Object.keys(roles)) o[k] = k === "roam" ? "South side between the mats. Wait for the director's call." : k[0] === "w" ? "Hold your mat. Both wrestlers, edge of the circle." : "Faces on your mat.";
        return o;
      }
      for (const [k, R] of Object.entries(roles)) {
        const here = onMat(b, R);
        if (k === "roam") o[k] = sitId === "raise" ? `Get to mat ${m} for the hand raise, straight on.` : `Go to mat ${m}. That's the moment.`;
        else if (k[0] === "w") o[k] = here ? (sitId === "raise" ? "Hold the hand raise." : "That's your mat. Tighter: shoulders and the ref.") : "Hold your mat. Both wrestlers, edge of the circle.";
        else o[k] = here ? (sitId === "raise" ? "Straight on to the winner." : "Down low on the shoulders and the ref's hand.") : "Faces on your mat.";
      }
      return o;
    },
    shots: [
      ["Matches going", "The mat with the best match", "Both wrestlers, edge of the circle", "Every other camera holds its own mat"],
      ["Pin or near fall", "That mat's camera", "Tighter, shoulders and the ref", "{roam} heads to that mat"],
      ["Match ends", "{roam} or that mat's handheld", "The hand raise", "Wides hold their mats"],
    ],
    situ: [
      ...(n === 2 ? [["Benches", "The table is on the south side under the camera mezzanine. Ozark's bench runs along the north side, across from the cameras, so the wides get our reactions in the background. The mats touch, and opponents sit at the two ends: handhelds work the south (table-side) edge, off the seam and away from the ends."]] : []),
      ["Two big moments at once", "Stay on the one involving Ozark. Replay the other if anyone recorded it."],
      ["Between rounds", "Wides reset on their mats. The roaming camera gets the next Ozark wrestler warming up."],
    ],
    director: [
      "Live on the mat with the closest or most important match. Show the other mats in the scorebug or as quick cuts.",
      "Call the roaming camera to a mat before the moment, not after.",
      "Never cut away from a mat in the middle of a scramble.",
    ],
  };
}
