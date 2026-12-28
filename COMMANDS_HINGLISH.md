# Revaa Voice Commands — Hinglish Guide

Revaa speech ko text transcript me leta hai, us text ko local parser se action me badalta hai, aur phir YouTube, browser ya page-interaction handler ko bhejta hai. Content script console me `[Revaa] Transcript:` ke saath pehchana gaya final text dikhata hai; interim text `[Revaa] Live transcript:` me aa sakta hai. Yeh commands DevTools console me execute nahi hote—console messages diagnostics hain. Har command ka ek parsed action hota hai.

Neeche diye gaye phrases parser ke supported examples hain. Speech recognition punctuation/capitalization badal sakta hai. Jahan number ya naam diya ho, us jagah apni value bolen.

## Playback aur seek

| Bolne ka command | Kya karega |
| --- | --- |
| `play`, `resume`, `video chalao` | Video chalata/resume karta hai. |
| `pause`, `video roko`, `रोक दो` | Video pause karta hai. |
| `stop` | Playback pause karta hai; session band karne ke liye `cancel` bolein ya Stop button dabayein. |
| `next video`, `agla video chalao`, `अगला वीडियो` | Agla YouTube video kholta hai. |
| `next short`, `agla short`, `previous short`, `पिछला शॉर्ट` | Shorts feed mein agla ya pichhla Short kholta hai. |
| `previous video`, `pichla video kholo`, `पिछला वीडियो` | Pichla YouTube video kholta hai. |
| `skip this video`, `skip video` | Agle video par jata hai. |
| `forward`, `aage badho`, `aage karo` | Video me 10 second aage karta hai. |
| `10 second aage karo`, `skip ahead 30 seconds` | Bataye gaye samay jitna aage seek karta hai. |
| `back`, `backward`, `rewind`, `peeche karo`, `10 seconds rewind` | Default 10 second ya bataye gaye samay jitna peeche karta hai. |
| `restart`, `replay`, `dobara chalao` | Current video ko shuru se chalata hai. |
| `go to beginning`, `start from beginning` | Video ke start par seek karta hai. |
| `go to end`, `jump to the end` | Video ke end ke paas seek karta hai. |
| `seek to 1:25`, `play at 2:10` | Timestamp par seek karta hai. |
| `jump to 50 percent` | Video ke bataye percentage par seek karta hai. |
| `skip intro` / `skip outro` | Intro ke liye 30 second aage; outro ke liye end ke paas seek. Chapter detect nahi hota. |

## Awaaz aur playback speed

| Bolne ka command | Kya karega |
| --- | --- |
| `mute`, `awaaz band karo` | Video mute karta hai. |
| `unmute`, `awaaz chalu karo` | Mute hatata hai. |
| `volume up`, `awaaz badhao`, `volume badhao` | Awaaz 10% badhata hai. |
| `volume down`, `awaaz kam karo`, `volume kam karo` | Awaaz 10% ghatata hai. |
| `set volume to 40 percent` | Awaaz ko diye gaye percentage par set karta hai. |
| `maximum volume` / `minimum volume` | Volume 100% / 0% karta hai. |
| `increase volume by 20%` / `decrease volume by 15%` | Diye gaye percentage jitna volume badhata/ghatata hai. |
| `faster`, `speed up`, `tez chalao` | Playback speed ek step badhata hai. |
| `slower`, `slow down`, `dheema chalao` | Playback speed ek step ghatata hai. |
| `normal speed`, `1x` | Speed 1x karta hai. |
| `set speed to 1.5x` | Di hui supported speed set karta hai. |

## YouTube navigation, search aur video selection

| Bolne ka command | Kya karega |
| --- | --- |
| `home`, `open YouTube home` | YouTube home kholta hai. |
| `subscriptions`, `shorts`, `history` | YouTube ka sambandhit section kholta hai. |
| `watch later`, `liked videos`, `playlists`, `library` | Sambandhit YouTube list kholta hai. |
| `trending`, `music`, `gaming`, `education` | Sambandhit YouTube section kholta hai. |
| `search YouTube for [query]` | YouTube par query search karta hai; query ke original akshar bachaye jaate hain. |
| `search`, `खोजो` | YouTube voice search ka microphone kholta hai. |
| `open search` | YouTube search text box par focus karta hai. |
| `play first video`, `open result 3`, `select video 2` | Context me numbered result/video kholta hai. |
| `open recommendation 2`, `play the first recommended video` | Right-side recommendation select karta hai. |
| `play 3rd video`, `play video number 3`, `play third`, `open video 5`, `play the second video` | Thumbnail badges ki wahi current numbering use karke video select/open karta hai. |
| `dusra video chalao`, `teesra video play karo`, `number 4 wala video chalao`, `pehla video kholo` | Hinglish/Hindi ordinal se indexed card select karta hai. |
| `open video 5`, `number 4 wala video chalao` | Side ke Mix/playlist videos aur dikhne wale Shorts cards bhi isi numbered list mein hain. Unke purple badge ka number bolen. |
| `open search result 2` | Search result number 2 kholta hai. |
| `open channel`, `go to channel`, `open notifications`, `open profile menu` | YouTube ke sambandhit visible section/control ko activate karta hai. |
| `open liked videos`, `open watch later`, `open my playlists`, `open my library` | Apni YouTube list/library kholta hai. |
| `next song`, `play next in playlist` | Playlist ka agla item chalata hai. |
| `previous song`, `play previous in playlist` | Playlist ka pichla item chalata hai. |
| `shuffle playlist`, `repeat playlist`, `toggle repeat` | Playlist ke visible shuffle/repeat control ko chalata hai. |
| `like video`, `unlike video` | Video like/unlike control activate karta hai. |
| `subscribe`, `unsubscribe`, `open channel` | Channel ka visible control activate/open karta hai. |

## Ads, captions, quality aur display

| Bolne ka command | Kya karega |
| --- | --- |
| `skip ad`, `skip ads`, `ad skip karo` | YouTube ka Skip button available ho to dabata hai. Shorts feed mein active ad detect ho to agle Short par jata hai. |
| `close ad`, `hide ad`, `report ad`, `ad info` | Sambandhit visible ad control kholta/activate karta hai. |
| `mute ad` | Video mute karta hai. |
| `captions on`, `captions off`, `toggle captions` | Captions control on/off/toggle karta hai. |
| `English subtitles`, `Hindi subtitles` | Caption language menu me language select karne ki koshish karta hai. |
| `set HD`, `set full HD`, `HD karo`, `एचडी करो` | YouTube video ko 1080p par set karta hai, agar available ho. |
| `720p`, `set quality to 1080p`, `auto quality` | Video quality set karta hai. |
| `higher quality`, `lower quality` | Quality menu me ek step badhata/ghatata hai. |
| `full screen`, `go fullscreen`, `make it fullscreen`, `expand video`, `full screen karo`, `video fullscreen mein karo`, `bada screen karo` | YouTube player ko focus karke `F` shortcut bhejta hai. Active YouTube tab par Chrome debugger se browser-level F input bhejta hai aur fullscreen verify karta hai. Extension reload ke baad debugger permission allow karein; temporary debugging banner aa sakta hai. |
| `exit fullscreen`, `close fullscreen`, `normal screen`, `minimize video`, `fullscreen band karo`, `chhoti screen karo`, `wapas normal karo` | Active video fullscreen se bahar aata hai; normal mode me ho to kuch nahi karta. |
| `theater mode`, `cinema mode`, `mini player` | YouTube ke visible display control ko activate karta hai. |
| `open settings`, `close settings` | Player settings menu kholta/band karta hai. |
| `sort comments`, `go to comments`, `go to description`, `collapse description` | Comments tak scroll ya description expand/collapse karta hai. |
| `scroll to top`, `scroll to bottom`, `go to recommended videos` | Page ke edge ya recommendation section tak scroll karta hai. |
| `hide player controls`, `show player controls` | YouTube player ki upar aur neeche ki control bars chhupata ya wapas dikhata hai. |
| `ambient mode`, `ambient mode off` | YouTube settings mein Ambient Mode available ho to use change karta hai. |
| `add to queue` | Video menu mein Add to queue option khula ho to use activate karta hai. |

## Browser commands

## Any-site media commands

YouTube uses its dedicated player adapter. Other regular websites use the visible HTML audio/video element when the site exposes one.

NetMirror jaise pages par `search Panchayat` current site ki search use karta hai; `search YouTube for Panchayat` YouTube kholta hai. Purple thumbnail number bolkar `play first video` ya `open search result 2` try karein. `open search` site ka search box focus karta hai. Embedded player par play, pause, seek, volume aur speed commands accessible HTML media par kaam karte hain; site ke custom controls, captions aur fullscreen ki availability player par depend karti hai. Numbered selection aur search request ke baad result check karein.

| Bolne ka command | Kya karega |
| --- | --- |
| `play`, `resume`, `pause`, `stop` | Visible HTML media ko chalata ya rokta hai. |
| `mute`, `unmute`, `volume up`, `volume down`, `set volume to 50 percent` | Media ka mute aur volume badalta hai. |
| `forward 30 seconds`, `rewind 10 seconds`, `restart`, `jump to 50 percent` | Current media me seek karta hai. |
| `speed 1.5x`, `faster`, `slower`, `normal speed` | Media playback speed badalta hai. |

Ye site ke custom player, DRM restrictions, ya non-HTML media par kaam karne ki guarantee nahi deta. Unsupported ya blocked action Inspect log me error dikhata hai.

| Bolne ka command | Kya karega |
| --- | --- |
| `open tab`, `new tab` | Naya tab kholta hai. |
| `close tab`, `close current tab`, `tab band karo` | Current tab band karta hai. |
| `close all tabs`, `tabs band karo` | Confirmation maangta hai; confirm par Revaa wala tab chhodkar baaki tabs band karta hai. |
| `next tab`, `previous tab`, `switch to tab 3` | Browser tab badalta hai. |
| `reopen closed tab` | Aakhri band tab restore karta hai. |
| `browser back`, `browser forward` | Browser history me pichhe/aage jata hai. |
| `go back` | Ambiguous hone ke karan koi action nahi karta; `browser back` ya `previous video` saaf bolen. |
| `open example.com`, `go to https://example.com` | HTTP/HTTPS address kholta hai. |
| `search web for [query]`, `search Google for [query]` | Web search results kholta hai. |
| `find on page [text]` | Current page mein diya hua text dhoondhta hai. |
| `reload page`, `zoom in`, `zoom out`, `reset zoom` | Page refresh ya zoom badalta hai. |
| `open browser history`, `open browser downloads`, `open browser bookmarks` | Chrome ka sambandhit page kholta hai. |

## Page, keyboard aur mouse/DOM interaction

Ye commands page ke visible DOM elements par kaam karte hain; unique target milna zaroori hai.

| Bolne ka command | Kya karega |
| --- | --- |
| `click search`, `press the sign in button`, `activate [naam]` | Naam se match hue ek visible element ko click karta hai; risky click confirmation maang sakta hai. |
| `click the second button`, `click first link` | Nirdharit role ka numbered visible element click karta hai. |
| `open [naam] in a new tab` | Naam se match hua link naye tab me kholta hai. |
| `focus search box`, `focus [naam] input` | Search box ya named input focus karta hai. |
| `next input`, `previous input` | Agle/pichhle form input par focus karta hai. |
| `focus next interactive element`, `focus previous interactive element` | Agle/pichhle visible interactive control par focus karta hai. |
| `type [text]`, `write [text]`, `[text] likho` | Focused editable field me wahi text type karta hai. |
| `press enter`, `press escape`, `press tab`, `press backspace` | Supported key focused element ko bhejta hai. Enter ka submit behavior simit hai. |
| `press control a`, `press ctrl c`, `press ctrl v` | Select all, copy ya paste action chalata hai. |
| `close popup`, `dismiss dialog` | Visible dialog ka clear close/dismiss control activate karta hai. Consent ya doosra choice khud select nahi karta. |
| `focus main content`, `go to page content` | Page ke main landmark/article par keyboard focus le jata hai. |
| `select all`, `copy`, `cut`, `paste`, `undo`, `redo` | Focused editable field me supported editing action karta hai. |
| `delete previous word` | Cursor ke pehle ka word mitata hai. |
| `scroll down`, `scroll up`, `scroll down one screen` | Page ko scroll karta hai. |
| `scroll down by 300 pixels`, `scroll up inside [naam]` | Page/naam wale container ko nirdharit distance scroll karta hai. |
| `scroll continuously down`, `scroll continuously up` | Lagatar scroll karta hai; agla voice command aate hi rukta hai. |
| `scroll down inside [naam]`, `scroll up inside [naam]` | Match hue page container ke andar scroll karta hai. |
| `stop scrolling` | Lagatar scrolling rokta hai; playback pause nahi hota. |
| `slide down`, `swipe up` | Saadharan page par scroll; Shorts par agla/pichla Short. |
| `click next button`, `click previous link` | Agle/pichhle interactive element par focus karta hai; OS mouse click nahi hota. |
| `double click [naam]`, `right click [naam]`, `drag`, `hover over [naam]` | Parser unsupported pointer intent report karta hai; browser extension trusted pointer gesture nahi bana sakta. |

## Session control aur confirmation

| Bolne ka command | Kya karega |
| --- | --- |
| `confirm` | Pending protected action ko confirm karta hai. |
| `decline`, `no cancel` | Pending action cancel karta hai. |
| `cancel`, `stop listening`, `close Revaa` | Microphone session band karta hai aur persistent auto-start ko off karta hai. Dobara chalane ke liye Start ya switch on karein. |

## Parser ke kuch kaam ke niyam

- `previous video` / `pichla video kholo` Revaa ke dekhe hue last different video ko kholta hai. `previous song` playlist ka previous item hai. Tracking Revaa enable rehne ke dauran shuru hoti hai.
- `next tab` browser tab hai; `next video` YouTube video hai.
- `browser back` browser history hai; `previous video` YouTube navigation hai. Sirf `go back` nahi chalaya jata.
- `forward` media me chhota seek hai; `browser forward` history hai.
- `stop scrolling` scroll rokta hai; `pause` video rokta hai.
- Ek hi utterance me vipreet playback actions hon to parser unknown deta hai.
- `click`/DOM commands ka natija page ke accessible, visible elements par nirbhar karta hai. OS cursor ko chalana ya trusted physical input banana supported nahi hai.

## Nearby-word correction

Unrecognized commands across all categories now get a conservative spelling/phonetic fallback: `paws video` → `pause video`, `browzer back` → `browser back`, `scrlol down` → `scroll down`, `coppy` → `copy`. The shared parser tries at most two command-word replacements, supports adjacent-letter transpositions, and rejects equally close matches with different meanings. This does not guarantee recovery of every incorrect transcript.

Exact commands take priority. Search queries, typed text, names and targets stay verbatim. Negations, non-speech labels such as `[MUSIC]`, and ambiguous commands are not autocorrected into actions. Confirmation must be spoken exactly. Brave's popup shows an arrow to the corrected command when a correction is used.

### Quick player commands
- **full screen** → trusted F key; enable **Enable trusted player controls** in popup. Already-fullscreen player stays fullscreen.
- **go to this channel** / **open this channel** → current video or active Short channel.
- **mini** / **mini player** → enter miniplayer; **exit mini player** → expand.

## Hand gesture controls

`open camera` se bottom-right panel mein camera preview aur hand landmarks dikhte hain. Browser permission mange to allow karo. Page poori tarah navigate hone par camera thodi der rukta hai aur permission aur browser policy allow karein to naye page par dobara chalu hota hai. Hide sirf preview collapse karta hai; `close camera` ya panel ka close button camera release karta hai. Tracking device par hoti hai; lighting aur hand position se recognition badal sakti hai.

| Gesture | Action |
| --- | --- |
| Ek khuli hatheli | Video pause; auto-scroll chal raha ho to pehle scroll stop |
| Ek rock sign (index aur chhoti ungli) ya shaka | YouTube voice search |
| Dono haathon se rock sign | Gesture recognition on/off; camera chalta rehta hai |
| Anguthe aur index se L | Fullscreen toggle |
| Thumb up / thumb down | Playback speed badhao / ghatao |
| Thumb, index aur middle finger khuli | Mute / unmute |
| Teen ungliyan / chaar ungliyan | YouTube home / Shorts kholo |
| Index ungli side mein | Browser back |
| Sirf index ungli thodi upar uthao | Neeche scroll; Shorts mein next Short |
| Index aur middle ungli ek saath thodi upar uthao | Upar scroll; Shorts mein previous Short |
| Dono haathon ki index ungli khuli | Auto-scroll down |
| Dono haathon ki index aur middle ungli khuli | Auto-scroll up |
| Dono hatheliyan camera ki taraf / ulta | 10 seconds forward / rewind |
| Dono haathon se heart shape | Like |
| Band mutthi hilao; OK sign | Pointer move; pointer par click |

Finger gesture ke baad lagbhag 800 ms ka pause rakho aur ungliyan neeche karke agla gesture karo. Pointer clicks website par synthetic clicks hain; kuch sites unhe accept nahi karti. Gesture action active website tab par bheja jata hai.
