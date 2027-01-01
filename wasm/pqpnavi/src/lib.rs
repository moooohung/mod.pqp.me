use navpack::{Archive, Event};
use pqpnavi_core::guide::{
    Crossing, Guide, Landmark, Limits, Phrasebook, RoadPoint, Route, RouteState, Snapshot, SpeedLimit, Toll, Weather,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
struct RoadPointDto {
    #[serde(default)]
    junction: bool,
    #[serde(default)]
    fast: bool,
    #[serde(default)]
    urban: bool,
    #[serde(default)]
    tunnel: bool,
    #[serde(default)]
    lanes: u8,
    #[serde(default)]
    highway: Option<bool>,
}

#[derive(Deserialize)]
struct CrossingDto {
    seg: usize,
    t: f32,
    z: f32,
}

#[derive(Deserialize)]
struct LandmarkDto {
    seg: usize,
    at: [f32; 3],
}

#[derive(Deserialize)]
struct TollDto {
    seg: usize,
    at: [f32; 3],
    #[serde(default)]
    fare_won: Option<u32>,
}

#[derive(Deserialize)]
struct RouteDto {
    dest: [f32; 3],
    points: Vec<[f32; 3]>,
    #[serde(default)]
    roads: Vec<RoadPointDto>,
    #[serde(default)]
    crossings: Vec<CrossingDto>,
    #[serde(default)]
    signals: Vec<LandmarkDto>,
    #[serde(default)]
    tolls: Vec<TollDto>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum RouteStateDto {
    None,
    Calculating { dest: [f32; 3] },
    Ready(RouteDto),
}

#[derive(Deserialize)]
struct SnapshotDto {
    time_ms: u32,
    driving: bool,
    pos: [f32; 3],
    heading_deg: f32,
    speed: f32,
    route: RouteStateDto,
    #[serde(default)]
    foggy: bool,
    #[serde(default)]
    rainy: bool,
    #[serde(default)]
    highway: bool,
}

impl From<RouteDto> for Route {
    fn from(r: RouteDto) -> Route {
        Route {
            dest: r.dest,
            points: r.points,
            roads: r
                .roads
                .into_iter()
                .map(|p| RoadPoint {
                    junction: p.junction,
                    fast: p.fast,
                    urban: p.urban,
                    tunnel: p.tunnel,
                    lanes: p.lanes,
                    limit: p.highway.map(SpeedLimit::setting),
                })
                .collect(),
            crossings: r.crossings.into_iter().map(|c| Crossing { seg: c.seg, t: c.t, z: c.z }).collect(),
            signals: r.signals.into_iter().map(|l| Landmark { seg: l.seg, at: l.at }).collect(),
            tolls: r
                .tolls
                .into_iter()
                .map(|t| Toll { site: Landmark { seg: t.seg, at: t.at }, fare_won: t.fare_won })
                .collect(),
            ..Route::default()
        }
    }
}

#[derive(Serialize)]
struct SayDto {
    event: &'static str,
    at_m: Option<u32>,
    duration_ms: u32,
    remaining_m: Option<f32>,
    node: Option<[f32; 3]>,
    utterance_ids: Vec<u16>,
    distance_m: Option<u32>,
}

#[derive(Serialize)]
struct StepDto {
    say: Option<SayDto>,
    dropped: Vec<SayDto>,
}

#[derive(Serialize)]
struct DlcSummaryDto {
    phrase_count: usize,
    book: HashMap<String, u32>,
    ids: Vec<u16>,
}

/// The 36 phrases and 3 chimes shipped in public/voices/pqpnavi-ko.
const BUILTIN_CLIPS: &[u16] = &[
    100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110,
    201, 202,
    300, 301, 302, 303, 304, 305, 306, 310, 312, 313, 314, 338, 340,
    400,
    900, 901, 902, 907,
    1001, 1003, 1090,
    2101, 2102,
];

fn default_phrasebook() -> Phrasebook {
    let mut book = Phrasebook::new();
    for &id in BUILTIN_CLIPS {
        book.insert(id, 900);
    }
    book.insert(navpack::effect::ALARM, 350);
    book.insert(navpack::effect::START, 500);
    book.insert(navpack::effect::LAST_STAGE, 450);
    book
}

fn map_say(s: pqpnavi_core::guide::Say) -> SayDto {
    SayDto {
        event: s.event.name(),
        at_m: s.at_m,
        duration_ms: s.duration_ms,
        remaining_m: s.remaining_m,
        node: s.node,
        utterance_ids: s.utterance.ids().to_vec(),
        distance_m: s.utterance.distance_m(),
    }
}

#[wasm_bindgen]
pub struct PqpNaviGuide {
    guide: Guide,
    city_kmh: u32,
    highway_kmh: u32,
    custom_archive: Option<Archive>,
}

#[wasm_bindgen]
impl PqpNaviGuide {
    #[wasm_bindgen(constructor)]
    pub fn new(city_kmh: u32, highway_kmh: u32) -> PqpNaviGuide {
        PqpNaviGuide {
            guide: Guide::new(default_phrasebook(), Limits::from_kmh(city_kmh, highway_kmh)),
            city_kmh,
            highway_kmh,
            custom_archive: None,
        }
    }

    #[wasm_bindgen(js_name = reset)]
    pub fn reset(&mut self) {
        let book = self.custom_archive.as_ref().map(Archive::phrasebook).unwrap_or_else(default_phrasebook);
        self.guide = Guide::new(book, Limits::from_kmh(self.city_kmh, self.highway_kmh));
    }

    #[wasm_bindgen(js_name = loadDlc)]
    pub fn load_dlc(&mut self, bytes: Vec<u8>) -> Result<String, String> {
        let archive = Archive::parse(bytes).map_err(|e| e.to_string())?;
        let raw_book = archive.phrasebook();
        let mut ids: Vec<u16> = raw_book.keys().copied().collect();
        ids.sort_unstable();
        let book_json: HashMap<String, u32> = raw_book.iter().map(|(k, v)| (k.to_string(), *v)).collect();
        let summary = DlcSummaryDto { phrase_count: raw_book.len(), book: book_json, ids };
        self.guide = Guide::new(raw_book, Limits::from_kmh(self.city_kmh, self.highway_kmh));
        self.custom_archive = Some(archive);
        serde_json::to_string(&summary).map_err(|e| e.to_string())
    }

    #[wasm_bindgen(js_name = clearDlc)]
    pub fn clear_dlc(&mut self) {
        self.custom_archive = None;
        self.guide = Guide::new(default_phrasebook(), Limits::from_kmh(self.city_kmh, self.highway_kmh));
    }

    #[wasm_bindgen(js_name = phraseMp3)]
    pub fn phrase_mp3(&self, id: u16) -> Option<Vec<u8>> {
        let archive = self.custom_archive.as_ref()?;
        let takes = archive.takes(id);
        let chosen = takes.first().copied()?;
        archive.mp3(chosen).map(<[u8]>::to_vec)
    }

    pub fn step(&mut self, snapshot_json: &str) -> Result<String, String> {
        let dto: SnapshotDto = serde_json::from_str(snapshot_json).map_err(|e| e.to_string())?;
        let route = match dto.route {
            RouteStateDto::None => RouteState::None,
            RouteStateDto::Calculating { dest } => RouteState::Calculating { dest },
            RouteStateDto::Ready(r) => RouteState::Ready(r.into()),
        };
        let weather = if dto.foggy {
            Weather::Fog
        } else if dto.rainy {
            Weather::Rain
        } else {
            Weather::Clear
        };
        let snap = Snapshot {
            time_ms: dto.time_ms,
            driving: dto.driving,
            pos: dto.pos,
            heading_deg: dto.heading_deg,
            speed: dto.speed,
            route,
            weather,
            limit: SpeedLimit::setting(dto.highway),
        };
        let out = self.guide.step(&snap);
        let dto_out = StepDto { say: out.say.map(map_say), dropped: out.dropped.into_iter().map(map_say).collect() };
        serde_json::to_string(&dto_out).map_err(|e| e.to_string())
    }
}

#[derive(Serialize)]
struct ManeuverDto {
    index: usize,
    event: &'static str,
    node: [f32; 3],
}

/// The maneuvers the guide announces on a route, in route order, for the sign that shows the next one.
#[wasm_bindgen(js_name = routeManeuvers)]
pub fn route_maneuvers(route_json: &str) -> Result<String, String> {
    let dto: RouteDto = serde_json::from_str(route_json).map_err(|e| e.to_string())?;
    let route: Route = dto.into();
    let list: Vec<ManeuverDto> = pqpnavi_core::guide::maneuvers(&route, |_| true)
        .into_iter()
        .map(|m| ManeuverDto { index: m.index, event: m.event.name(), node: m.node })
        .collect();
    serde_json::to_string(&list).map_err(|e| e.to_string())
}

#[wasm_bindgen(js_name = allEvents)]
pub fn all_events() -> String {
    let names: Vec<&str> = Event::ALL.iter().map(|e| e.name()).collect();
    serde_json::to_string(&names).unwrap()
}

#[wasm_bindgen(js_name = hasCamera)]
pub fn has_camera(pos_x: f32, pos_y: f32) -> bool {
    pqpnavi_core::guide::has_camera([pos_x, pos_y, 0.0])
}

#[wasm_bindgen(js_name = isHighway)]
pub fn is_highway(name: &str) -> bool {
    pqpnavi_core::guide::is_highway(name)
}
