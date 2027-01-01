// The same validated play graph as Story Path. Positions, sensory layers and
// encounters are keyed by room ID so a renderer never owns progression.
import {validateProduction,playRoom} from '../../../creator-suite/story-production-tools-v1.mjs';

export const places = {}, dialogue = [];
const rooms=[];
function room(id,x,y,title,description,sight,strain,actor,line,detail,object,pressure=0){
  places[id]={x,y,z:0,sight,strain,actor,detail,object,pressure};
  dialogue.push({character:actor,text:line});
  rooms.push({id,title,description,cues:[dialogue.length],choices:[]});
}
room('class',0,0,'The last bell','Late light pools on Mrs. Kilpatrick’s desk. She slides my notebook back, open to a drawing I don’t remember making.',
  'My classmates lean toward the windows on long green stems. A petal lands on my wrist. In my left eye every vein is a tiny road.',
  'The stems knot around my chair. I can hear every thirsty flower swallowing air.',
  'Mrs. Kilpatrick','Would you draw the part you’re sure of? We can leave the rest in pencil.',
  'Three strokes in the margin. The last one crosses the edge of the page and continues on my desk.','notebook');
room('hall',1,0,'The long corridor','Every locker door clicks at once. A hall monitor blocks the stairs. Behind him a cat scratches a gold line into the paint.',
  'He wears a neat row of borrowed smiles. The bottom one is shaking.',
  'His smiles unzip to show a hallway inside his mouth. There are no exits in it.',
  'The monitor','Your friends will just get confused. Come upstairs alone and we’ll sort out what you saw.',
  'His badge is a visitor sticker. He keeps covering the date with his thumb.','visitor slip',1);
room('fern',1,1,'Gold in the ferns','The door swings shut on a hundred fluorescent lights. Blue ferns fold themselves around my ankles. Scribble holds up a paw.',
  'One of his eyes holds the moon. In the other I see myself, small enough to fit under a leaf.',
  'Every frond is a hand and every hand points at the scar. Even the cat’s eyes have turned into searchlights.',
  'Scribble','Slow down. What did the thing actually say, before you gave it teeth?',
  'The fronds fold a beat before my foot comes down. They’re showing me where I could step.','glow seed',2);
room('pipes',2,1,'The walking monument','A thing built of spouts and old iron uproots itself. Its left foot comes down where my shadow was.',
  'A little face like a tired plumber’s floats behind a grate. Each pipe sings a different vowel.',
  'The valves grow red pupils. Whatever I look at grows another mouth to shout with.',
  'The keeper','You woke it. Fix it this second or everyone in the village pays.',
  'The warning whistle sounds only on the exhale. There’s time to cross while it breathes in.','reed',2);
room('shelter',2,2,'A house of stone','The door fits a cat. The kitchen beyond it fits a cathedral. Four tiny tenants set out a fifth cup.',
  'The hostess is made of little windows. Warm light moves from one to another as she pours.',
  'There’s a face at every window and each one knows I brought the thing outside.',
  'The hostess','You can stay for tea even if you never tell us your name.',
  'The cup has been mended with gold. Under it is a map of the ridge.','tea');
room('ridge',1,2,'Beacon Hill','The hill dwindles to a point under a sky of turning keys. Far below, something pulses through the roofs.',
  'Each house rises and falls like a sleeping chest. One is breathing twice as fast.',
  'The whole valley has my pulse. I can’t tell which of us is running out of air.',
  'Scribble','A beacon can bring somebody home. It can also tell a hungry thing where dinner lives.',
  'A wire runs down through the rock. The other end vibrates with the bass line of a concert.','filament',1);
room('shrine',0,2,'The carved stone','A hollow in the trees. Two small handprints interrupt the carving. One fits the hand I had when I was seven.',
  'Delia’s outline fills with summer leaves. I can see the daylight through her fingers.',
  'Every leaf falls at once. For a second I am seven again and losing her all over.',
  'Delia','You can ask me where I went. I might have to say I don’t know.',
  'One cut is newer than the rest. It reads UNKNOWN. The stone hums when I leave it that way.','rubbing',2);
room('woods',0,1,'The tree line','The school fence ends in a tangle of sumac. There’s a gap just wide enough for two kids walking sideways.',
  'A ribbon of pinkie fingers links the shadows of the trees.',
  'All those fingers tighten into fists. The path goes thin as a thread.',
  'Delia’s echo','If we go in together, will you remember the way out?',
  'Somebody tied two blue laces around a low branch. The knots face home.','blue lace',1);
room('stop',0,-1,'The bus stop','Bakery steam rolls over the curb. A man asleep on a jacket has left his cup where the bus door will open.',
  'Porcelain masks bloom on passing faces. A man’s phone spreads into a shield. Maya squeezes my hand.',
  'White masks seal the street from wall to wall. Every blank eye is asking what I’m going to do about it.',
  'Maya','Want me to ask him what he needs while you watch for the bus?',
  'He’s awake. He points at the timetable, then at a tiny handwritten change of platform.','timetable',1);
room('stoop',-1,-1,'The bakery steps','Two kids trade jokes on the steps. A third folds a paper bag smaller and smaller.',
  'A scoreboard flickers above their heads. The meaner the joke, the prettier the numbers.',
  'My own name lights up in last place. The numbers are loud enough to drown out the boy.',
  'The taller kid','It was a compliment. You heard it wrong. Ask anyone.',
  'The smallest kid wrote a joke on the bag. Nobody has asked him to read it.','paper bag',1);
room('ward',1,-1,'The vending alcove','The machine takes Juno’s quarter and keeps the crackers. Outside the hospital window a bus kneels at the curb.',
  'A second, hollow-eyed face crosses Juno’s in the green light. Her pinkie hooks mine, solid and warm.',
  'The second face won’t slide away. It reaches my eyes a moment before Juno does.',
  'Juno','Tell me the part we both saw first. Then I’ll tell you the rest of mine.',
  'Our reflections blink together when the compressor stops. The quarter rolls back out.','quarter');
room('window',4,0,'Two knocks','My headset is buzzing. Raven is at the bedroom door. Jess, somehow, is outside my second-floor window.',
  'Two silhouettes overlap in the glass. I count three shadows.',
  'The glass fills with hands. Which of them is knocking from my side?',
  'Jess','Mage, can I come in before we get to the part where you tell me this is perfectly normal?',
  'The buzz repeats every eleven seconds, including when the headset is off.','headset');
room('table',4,-1,'The lunch table','Raven sets her tray down between me and Jess. Marco decides his sandwich deserves his full attention.',
  'Raven’s shadow sits before she does. Jess’s stays on its feet.',
  'A chess clock ticks louder every time I look from one girl to the other.',
  'Raven','One concert, just us. Do you need Jess to approve everything you do?',
  'The ticket admits two. There’s no name on the second line.','ticket',1);
room('club',3,-1,'Last act','Bass shakes the dust off the exit sign. Someone has taped a strip of blue paper over the backstage lock.',
  'The crowd is one enormous heart. There’s a missed beat where the drummer should be.',
  'The heart squeezes. The exit sign goes as small as a pin.',
  'The promoter','I never promised a ride home. You’re making a scene.',
  'A text on the flyer promises a shuttle after the encore. The number still works.','flyer',2);
room('booth',3,0,'The sound booth','One green LED jumps on an unplugged channel. Beyond the glass, a hill rises where the stage should be.',
  'The engineer’s hands move like twin birds. One keeps time with the hill.',
  'Each beat peels another feather off the engineer’s hands.',
  'The engineer','If you can get a reply on that channel I’ll keep it open.',
  'Three pulses. A pause long enough for an answer. An old tape marked HOPE.','tape',1);
room('archive',3,1,'Sable’s stacks','A scarlet booklet sticks out of a row of school yearbooks. An index card marks a page about isolation.',
  'The librarian’s glasses hold a constellation of names. One of them is mine.',
  'The names run into a single black line drawn through my own.',
  'Sable Vale','Some pages survived because people made copies. Write down what worked for you.',
  'A pencilled footnote in the Crimson Playbook says to compare accounts before drawing conclusions.','playbook');
room('mirror',3,2,'The answering glass','Two rooms share one pane of silver. A hand on the far side waits a fraction of an inch from mine.',
  'My reflection is a boy in a headset. The scar crosses his face when I tilt mine.',
  'I see a thousand versions of the same hand letting go.',
  'The reflection','Pick which one of you gets to go home. Decide now.',
  'The frame has two independent catches. Nothing here says one must stay closed.','silver thread',2);
room('arcade',4,1,'The frozen lobby','Rodge hangs halfway up a virtual cliff. Dish’s avatar is still moving, dragging a frozen voice behind it.',
  'Rodge is a kite caught on a nail. Every laugh pulls the string tighter.',
  'The string wraps around my teeth. I can taste the next joke.',
  'Dish','If you were really on my team, you’d boot Rodge.',
  'His microphone light is still on. Rodge can hear every word.','patch cable',1);

const reverse={north:'south',east:'west'};
function link(a,dir,b){
  const put=(from,label,target)=>rooms.find(r=>r.id===from).choices.push({label,target});
  put(a,dir,b);put(b,reverse[dir],a);
}
for(const a of rooms)for(const b of rooms){
  const dx=places[b.id].x-places[a.id].x,dy=places[b.id].y-places[a.id].y;
  if(dx===1&&!dy)link(a.id,'east',b.id);
  if(dy===1&&!dx)link(a.id,'north',b.id);
}
export const graph=validateProduction('play',{start:'class',rooms},{dialogue});
export const roomAt=id=>playRoom(graph,id);
export const between=['fern','ridge','shrine','shelter','pipes','mirror'];
export const trials={
  hall:['isolation','ally','He steps aside. A girl at the stairs waves me through.'],
  stoop:['denial','facts','The boy unfolds his bag and delivers his own punch line. The scoreboard goes dark.'],
  pipes:['urgency','name','The keeper calls a halt. The iron giant settles down to listen.'],
  table:['isolation','boundary','Raven uncaps a pen. “Fine. You fill out the second name.”'],
  club:['denial','facts','The promoter finds the keys. Three stranded kids get a lift.'],
  mirror:['false choice','name','A third outline appears in the silver. There’s room for both of us.'],
  arcade:['guilt','ally','Rodge unmutes. “I’ve been here the whole time.” Dish goes very quiet.']
};
