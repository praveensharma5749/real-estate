-- CHG-013 (LST-025..028, ADR-0012): optional property questions on the Property details step.
-- Questions, options and which categories see them are master data (LST-026, BR-002); answers are one row per chosen option.

create table property_question_sections (
  id smallint generated always as identity primary key,
  code text not null unique, name text not null,
  sort_order int not null default 0, is_active boolean not null default true
);

create table property_questions (
  id smallint generated always as identity primary key,
  section_id smallint not null references property_question_sections(id),
  code text not null unique, text text not null,
  is_multiple boolean not null default false,          -- LST-026: several answers allowed (CCTV, drinking water)
  sort_order int not null default 0, is_active boolean not null default true
);

create table property_question_options (
  id smallint generated always as identity primary key,
  question_id smallint not null references property_questions(id) on delete cascade,
  code text not null, label text not null,
  is_none boolean not null default false,              -- LST-026: "None" cannot be combined with other answers
  sort_order int not null default 0,
  unique (question_id, code),
  unique (question_id, id)                             -- target of the answers' composite foreign key
);

create table property_question_categories (
  question_id smallint not null references property_questions(id) on delete cascade,
  category_id smallint not null references property_categories(id) on delete cascade,
  primary key (question_id, category_id)
);

-- LST-027: the composite foreign key makes sure an answer's option belongs to its question
create table listing_question_answers (
  listing_id bigint not null references listings(id) on delete cascade,
  question_id smallint not null,
  option_id smallint not null,
  created_at timestamptz not null default now(),
  primary key (listing_id, question_id, option_id),
  foreign key (question_id, option_id) references property_question_options(question_id, id)
);

-- ---------- Seed (specs/listings/spec.md, "Questions and options") ----------
insert into property_question_sections (code, name, sort_order) values
('colony', 'Colony and building', 1), ('security', 'Security', 2), ('distances', 'How far is the nearest…', 3),
('surroundings', 'Surroundings', 4), ('inside', 'Inside the home', 5), ('parking', 'Parking and access', 6);

-- Option sets used to seed the options of each question
create temp table seed_option_sets (set_code text, code text, label text, is_none boolean, sort_order int);
insert into seed_option_sets values
('yes_no','yes','Yes',false,1), ('yes_no','no','No',false,2),
('gates','1','1',false,1), ('gates','2','2',false,2), ('gates','3_plus','3+',false,3),
('road_type','main','Main road',false,1), ('road_type','inner','Inner road',false,2), ('road_type','dead_end','Dead-end lane',false,3),
('homes_per_floor','1','1',false,1), ('homes_per_floor','2','2',false,2), ('homes_per_floor','3_4','3–4',false,3), ('homes_per_floor','5_plus','5+',false,4),
('lift','backup','Yes, works in power cuts',false,1), ('lift','no_backup','Yes, but not in power cuts',false,2), ('lift','none','No lift',false,3),
('guard','24h','24 hours',false,1), ('guard','night','Night only',false,2), ('guard','no','No',false,3),
('cctv','gate','Gate',false,1), ('cctv','parking','Parking',false,2), ('cctv','every_floor','Every floor',false,3), ('cctv','none','None',true,4),
('wall','full','Full',false,1), ('wall','partial','Partial',false,2), ('wall','no','No',false,3),
('lights','all','All',false,1), ('lights','some','Some',false,2), ('lights','none','None',false,3),
('distance','under_500m','Under 500 m',false,1), ('distance','500m_1km','500 m–1 km',false,2), ('distance','1_3km','1–3 km',false,3),
('distance','3_5km','3–5 km',false,4), ('distance','over_5km','Over 5 km',false,5),
('crowd','quiet','Quiet',false,1), ('crowd','moderate','Moderate',false,2), ('crowd','busy','Busy',false,3),
('traffic','no','No',false,1), ('traffic','little','A little',false,2), ('traffic','lot','A lot',false,3),
('flood','never','Never',false,1), ('flood','sometimes','Sometimes',false,2), ('flood','often','Often',false,3),
('sunlight','morning','Morning',false,1), ('sunlight','evening','Evening',false,2), ('sunlight','all_day','All day',false,3), ('sunlight','very_little','Very little',false,4),
('balcony','road','Road',false,1), ('balcony','park','Park',false,2), ('balcony','building','Building',false,3), ('balcony','open_space','Open space',false,4), ('balcony','none','No balcony',false,5),
('water_hours','yes','Yes',false,1), ('water_hours','fixed','Fixed times',false,2),
('drinking_water','municipal','Municipal',false,1), ('drinking_water','borewell','Borewell',false,2), ('drinking_water','tanker','Tanker',false,3),
('own_parking','covered','Covered',false,1), ('own_parking','open','Open',false,2), ('own_parking','none','None',false,3);

create temp table seed_questions (section text, code text, text text, set_code text, is_multiple boolean, sort_order int);
insert into seed_questions values
('colony','gated_colony','Is the home inside a gated (closed) colony?','yes_no',false,1),
('colony','gates','How many entry and exit gates are there?','gates',false,2),
('colony','road_two_cars','Is the colony road wide enough for two cars?','yes_no',false,3),
('colony','road_type','Is the home on a main road, inner road or dead-end lane?','road_type',false,4),
('colony','corner','Is it a corner property?','yes_no',false,5),
('colony','homes_per_floor','How many homes share the same floor?','homes_per_floor',false,6),
('colony','lift','Is there a lift, and does it work during power cuts?','lift',false,7),
('security','guard','Is there a guard for the building?','guard',false,8),
('security','cctv','Are there CCTV cameras?','cctv',true,9),
('security','intercom','Is there an intercom or video doorbell?','yes_no',false,10),
('security','visitor_register','Are visitors'' names recorded at the gate?','yes_no',false,11),
('security','boundary_wall','Is there a boundary wall around the property?','wall',false,12),
('security','street_lights','Are the street lights outside working?','lights',false,13),
('distances','near_hospital','Hospital with emergency care','distance',false,14),
('distances','near_medical_store','Medical store','distance',false,15),
('distances','near_school','School','distance',false,16),
('distances','near_college','College','distance',false,17),
('distances','near_grocery','Grocery shop or vegetable market','distance',false,18),
('distances','near_mall','Shopping mall','distance',false,19),
('distances','near_restaurant','Restaurant','distance',false,20),
('distances','near_park','Park or playground','distance',false,21),
('distances','near_bus_metro','Bus stop or metro station','distance',false,22),
('distances','near_railway','Railway station','distance',false,23),
('distances','near_airport','Airport','distance',false,24),
('distances','near_police','Police station','distance',false,25),
('distances','near_fire_station','Fire station','distance',false,26),
('distances','near_fuel','Petrol pump or EV charging point','distance',false,27),
('distances','near_bank','Bank or ATM','distance',false,28),
('distances','near_worship','Place of worship','distance',false,29),
('surroundings','crowded','How crowded is the area?','crowd',false,30),
('surroundings','traffic_noise','Can you hear traffic inside the home?','traffic',false,31),
('surroundings','noisy_place_200m','Is there a market, bar or marriage hall within 200 m?','yes_no',false,32),
('surroundings','drain_dump_factory','Is there an open drain, garbage dump or factory nearby?','yes_no',false,33),
('surroundings','wires_tower','Are there high-tension wires or a mobile tower close by?','yes_no',false,34),
('surroundings','road_floods','Does the road flood during heavy rain?','flood',false,35),
('surroundings','stray_dogs','Are stray dogs a problem in the lane?','yes_no',false,36),
('surroundings','empty_land_next_door','Is there empty land next door where a building could come up?','yes_no',false,37),
('inside','sunlight','Does sunlight come into the main rooms?','sunlight',false,38),
('inside','windows_all_rooms','Do all rooms have a window?','yes_no',false,39),
('inside','balcony_faces','Does the balcony face a road, park, building or open space?','balcony',false,40),
('inside','leakage_damp','Is there any leakage or damp on the walls?','yes_no',false,41),
('inside','water_24h','Does water come 24 hours?','water_hours',false,42),
('inside','drinking_water','Is the drinking water municipal, borewell or tanker?','drinking_water',true,43),
('inside','piped_gas','Is there a piped gas connection?','yes_no',false,44),
('inside','utility_area','Does the kitchen have a separate utility area?','yes_no',false,45),
('parking','own_parking','Does the home have its own parking space?','own_parking',false,46),
('parking','visitor_parking','Can visitors park inside?','yes_no',false,47),
('parking','emergency_access','Can an ambulance or fire engine reach the building?','yes_no',false,48),
('parking','wheelchair_access','Can a wheelchair reach the home without stairs?','yes_no',false,49);

insert into property_questions (section_id, code, text, is_multiple, sort_order)
select s.id, q.code, q.text, q.is_multiple, q.sort_order from seed_questions q join property_question_sections s on s.code = q.section;

insert into property_question_options (question_id, code, label, is_none, sort_order)
select pq.id, o.code, o.label, o.is_none, o.sort_order
from seed_questions q join property_questions pq on pq.code = q.code join seed_option_sets o on o.set_code = q.set_code
order by pq.id, o.sort_order;

-- A31: residential only for now; commercial or land can be added here later as data
insert into property_question_categories (question_id, category_id)
select q.id, c.id from property_questions q cross join property_categories c where c.code = 'residential';

drop table seed_questions;
drop table seed_option_sets;
