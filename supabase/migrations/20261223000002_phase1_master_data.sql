-- CHG-002 master / reference data (BR-002). Change values here or in a later migration; the app reads them via /api/v1/meta.

insert into roles (code, name, sort_order) values ('seller','Property owner',1), ('broker','Broker',2);

insert into property_categories (code, name, sort_order) values
('residential','Residential',1), ('commercial','Commercial',2), ('land','Land & plots',3);

insert into listing_purposes (code, name, sort_order) values ('sale','Sale',1), ('rent','Rent',2), ('lease','Lease',3);

insert into listing_statuses (code, name, sort_order) values
('draft','Draft',1), ('active','Active',2), ('inactive','Inactive',3), ('sold','Sold',4), ('rented','Rented',5);

insert into furnishing_types (code, name, sort_order) values
('unfurnished','Unfurnished',1), ('semi_furnished','Semi-furnished',2), ('fully_furnished','Fully furnished',3);

insert into facing_directions (code, name, sort_order) values
('north','North',1), ('north_east','North-East',2), ('east','East',3), ('south_east','South-East',4),
('south','South',5), ('south_west','South-West',6), ('west','West',7), ('north_west','North-West',8);

insert into construction_statuses (code, name, sort_order) values
('ready_to_move','Ready to move',1), ('under_construction','Under construction',2);

insert into ownership_types (code, name, sort_order) values
('freehold','Freehold',1), ('leasehold','Leasehold',2), ('cooperative_society','Co-operative society',3), ('power_of_attorney','Power of attorney',4);

insert into documentation_statuses (code, name, sort_order) values
('all_available','All documents available',1), ('partially_available','Some documents available',2), ('in_process','Documents in process',3);

insert into document_types (code, name, sort_order) values
('sale_deed','Sale deed / title deed',1), ('allotment_letter','Allotment letter',2), ('property_tax','Property tax receipt',3),
('electricity_bill','Electricity bill',4), ('approved_plan','Approved plan / layout',5), ('rera_certificate','RERA certificate',6),
('noc','No-objection certificate',7), ('occupancy_certificate','Occupancy / completion certificate',8), ('other','Other document',9);

insert into charge_frequencies (code, name, sort_order) values ('one_time','One-time',1), ('monthly','Monthly',2), ('yearly','Yearly',3);

insert into area_units (code, name, short_name, sq_ft_factor, sort_order) values
('sq_ft','Square feet','sq ft',1,1), ('sq_m','Square metres','sq m',10.763910,2), ('sq_yd','Square yards','sq yd',9,3), ('acre','Acres','acre',43560,4);

-- ---------- Property types and which purposes they allow ----------
insert into property_types (category_id, code, name, sort_order)
select c.id, t.code, t.name, t.sort_order from (values
  ('residential','flat','Flat / Apartment',1), ('residential','builder_floor','Builder floor',2),
  ('residential','independent_house','Independent house',3), ('residential','villa','Villa',4),
  ('residential','studio','Studio apartment',5), ('residential','penthouse','Penthouse',6),
  ('commercial','office','Office space',10), ('commercial','shop','Shop / Showroom',11),
  ('commercial','warehouse','Warehouse / Godown',12), ('commercial','coworking','Co-working space',13),
  ('land','residential_plot','Residential plot',20), ('land','commercial_plot','Commercial plot',21),
  ('land','agricultural_land','Agricultural land',22)
) as t(cat, code, name, sort_order) join property_categories c on c.code = t.cat;

insert into property_type_purposes (type_id, purpose_id)
select t.id, p.id from (values
  ('flat','sale'),('flat','rent'), ('builder_floor','sale'),('builder_floor','rent'),
  ('independent_house','sale'),('independent_house','rent'), ('villa','sale'),('villa','rent'),
  ('studio','sale'),('studio','rent'), ('penthouse','sale'),('penthouse','rent'),
  ('office','sale'),('office','rent'),('office','lease'), ('shop','sale'),('shop','rent'),('shop','lease'),
  ('warehouse','sale'),('warehouse','rent'),('warehouse','lease'), ('coworking','rent'),('coworking','lease'),
  ('residential_plot','sale'),('residential_plot','lease'), ('commercial_plot','sale'),('commercial_plot','lease'),
  ('agricultural_land','sale'),('agricultural_land','lease')
) as x(t, p) join property_types t on t.code = x.t join listing_purposes p on p.code = x.p;

-- ---------- Detail fields and which types use them (LST-005) ----------
insert into detail_fields (code, label, input_kind, help_text, sort_order) values
('built_up_area','Built-up area','area','Floor area including walls',1),
('carpet_area','Carpet area','area','Usable floor area inside the walls',2),
('super_built_up_area','Super built-up area','area','Built-up area plus share of common areas',3),
('plot_area','Plot / land area','area','Total land area',4),
('bedrooms','Bedrooms','integer',null,5),
('bathrooms','Bathrooms / washrooms','integer',null,6),
('balconies','Balconies','integer',null,7),
('floor_no','Floor number','integer','0 for ground floor, -1 for basement',8),
('total_floors','Total floors in building','integer',null,9),
('age_years','Property age (years)','integer','0 if new',10),
('facing_id','Facing','select','Direction the main entrance faces',11),
('covered_parking','Covered parking spaces','integer',null,12),
('open_parking','Open parking spaces','integer',null,13),
('furnishing_id','Furnishing','select',null,14),
('construction_status_id','Construction status','select',null,15),
('possession_date','Expected possession','date','Needed when under construction',16),
('available_from','Available from','date','For rent and lease',17);

-- R = required, O = optional
insert into property_type_fields (type_id, field_id, is_required)
select t.id, f.id, x.req = 'R' from (values
  -- flat-like homes
  ('flat','built_up_area','R'),('flat','carpet_area','O'),('flat','super_built_up_area','O'),('flat','bedrooms','R'),('flat','bathrooms','R'),
  ('flat','balconies','O'),('flat','floor_no','R'),('flat','total_floors','R'),('flat','age_years','O'),('flat','facing_id','O'),
  ('flat','covered_parking','O'),('flat','open_parking','O'),('flat','furnishing_id','R'),('flat','construction_status_id','R'),
  ('flat','possession_date','O'),('flat','available_from','O'),
  ('builder_floor','built_up_area','R'),('builder_floor','carpet_area','O'),('builder_floor','super_built_up_area','O'),('builder_floor','bedrooms','R'),
  ('builder_floor','bathrooms','R'),('builder_floor','balconies','O'),('builder_floor','floor_no','R'),('builder_floor','total_floors','R'),
  ('builder_floor','age_years','O'),('builder_floor','facing_id','O'),('builder_floor','covered_parking','O'),('builder_floor','open_parking','O'),
  ('builder_floor','furnishing_id','R'),('builder_floor','construction_status_id','R'),('builder_floor','possession_date','O'),('builder_floor','available_from','O'),
  ('penthouse','built_up_area','R'),('penthouse','carpet_area','O'),('penthouse','super_built_up_area','O'),('penthouse','bedrooms','R'),('penthouse','bathrooms','R'),
  ('penthouse','balconies','O'),('penthouse','floor_no','R'),('penthouse','total_floors','R'),('penthouse','age_years','O'),('penthouse','facing_id','O'),
  ('penthouse','covered_parking','O'),('penthouse','open_parking','O'),('penthouse','furnishing_id','R'),('penthouse','construction_status_id','R'),
  ('penthouse','possession_date','O'),('penthouse','available_from','O'),
  ('studio','built_up_area','R'),('studio','carpet_area','O'),('studio','super_built_up_area','O'),('studio','bathrooms','R'),('studio','floor_no','R'),
  ('studio','total_floors','R'),('studio','age_years','O'),('studio','facing_id','O'),('studio','covered_parking','O'),('studio','open_parking','O'),
  ('studio','furnishing_id','R'),('studio','construction_status_id','R'),('studio','possession_date','O'),('studio','available_from','O'),
  -- houses
  ('independent_house','built_up_area','R'),('independent_house','plot_area','R'),('independent_house','carpet_area','O'),('independent_house','bedrooms','R'),
  ('independent_house','bathrooms','R'),('independent_house','balconies','O'),('independent_house','total_floors','R'),('independent_house','age_years','O'),
  ('independent_house','facing_id','O'),('independent_house','covered_parking','O'),('independent_house','open_parking','O'),('independent_house','furnishing_id','R'),
  ('independent_house','construction_status_id','R'),('independent_house','possession_date','O'),('independent_house','available_from','O'),
  ('villa','built_up_area','R'),('villa','plot_area','R'),('villa','carpet_area','O'),('villa','bedrooms','R'),('villa','bathrooms','R'),('villa','balconies','O'),
  ('villa','total_floors','R'),('villa','age_years','O'),('villa','facing_id','O'),('villa','covered_parking','O'),('villa','open_parking','O'),
  ('villa','furnishing_id','R'),('villa','construction_status_id','R'),('villa','possession_date','O'),('villa','available_from','O'),
  -- commercial
  ('office','built_up_area','R'),('office','carpet_area','R'),('office','super_built_up_area','O'),('office','bathrooms','O'),('office','floor_no','R'),
  ('office','total_floors','R'),('office','age_years','O'),('office','facing_id','O'),('office','covered_parking','O'),('office','open_parking','O'),
  ('office','furnishing_id','R'),('office','construction_status_id','R'),('office','possession_date','O'),('office','available_from','O'),
  ('shop','built_up_area','R'),('shop','carpet_area','O'),('shop','bathrooms','O'),('shop','floor_no','R'),('shop','total_floors','O'),('shop','age_years','O'),
  ('shop','facing_id','O'),('shop','covered_parking','O'),('shop','open_parking','O'),('shop','furnishing_id','O'),('shop','construction_status_id','R'),
  ('shop','possession_date','O'),('shop','available_from','O'),
  ('warehouse','built_up_area','R'),('warehouse','plot_area','O'),('warehouse','age_years','O'),('warehouse','facing_id','O'),('warehouse','covered_parking','O'),
  ('warehouse','open_parking','O'),('warehouse','construction_status_id','R'),('warehouse','possession_date','O'),('warehouse','available_from','O'),
  ('coworking','built_up_area','R'),('coworking','floor_no','O'),('coworking','total_floors','O'),('coworking','covered_parking','O'),('coworking','open_parking','O'),
  ('coworking','furnishing_id','R'),('coworking','available_from','O'),
  -- land
  ('residential_plot','plot_area','R'),('residential_plot','facing_id','O'),('residential_plot','available_from','O'),
  ('commercial_plot','plot_area','R'),('commercial_plot','facing_id','O'),('commercial_plot','available_from','O'),
  ('agricultural_land','plot_area','R'),('agricultural_land','available_from','O')
) as x(t, f, req) join property_types t on t.code = x.t join detail_fields f on f.code = x.f;

-- ---------- Amenities ----------
insert into amenity_groups (code, name, sort_order) values
('building','Building & society',1), ('comfort','Comfort & utilities',2), ('business','Business facilities',3), ('land','Land & access',4);

insert into amenities (group_id, code, name, icon, sort_order)
select g.id, a.code, a.name, a.icon, a.sort_order from (values
  ('building','lift','Lift','arrow-up-down',1), ('building','power_backup','Power backup','battery-charging',2),
  ('building','security','24×7 security','shield-check',3), ('building','cctv','CCTV surveillance','cctv',4),
  ('building','gated_community','Gated community','door-closed',5), ('building','clubhouse','Clubhouse','building-2',6),
  ('building','swimming_pool','Swimming pool','waves',7), ('building','gym','Gym','dumbbell',8),
  ('building','garden','Garden / park','trees',9), ('building','play_area','Children''s play area','baby',10),
  ('building','visitor_parking','Visitor parking','car',11), ('building','fire_safety','Fire safety','flame',12),
  ('building','intercom','Intercom','phone',13), ('building','rainwater_harvesting','Rainwater harvesting','cloud-rain',14),
  ('comfort','air_conditioning','Air conditioning','air-vent',20), ('comfort','water_supply','24×7 water supply','droplets',21),
  ('comfort','internet','Internet / Wi-Fi ready','wifi',22), ('comfort','piped_gas','Piped gas','flame-kindling',23),
  ('comfort','modular_kitchen','Modular kitchen','cooking-pot',24), ('comfort','wardrobes','Wardrobes','shirt',25),
  ('business','reception','Reception area','concierge-bell',30), ('business','conference_room','Conference room','presentation',31),
  ('business','cafeteria','Cafeteria / pantry','coffee',32), ('business','loading_dock','Loading / unloading area','truck',33),
  ('business','service_lift','Service lift','arrow-up-down',34),
  ('land','boundary_wall','Boundary wall','fence',40), ('land','road_access','Paved road access','route',41),
  ('land','electricity_connection','Electricity connection','plug-zap',42), ('land','water_connection','Water connection','droplet',43),
  ('land','drainage','Drainage / sewage','waves',44)
) as a(grp, code, name, icon, sort_order) join amenity_groups g on g.code = a.grp;

insert into amenity_categories (amenity_id, category_id)
select a.id, c.id from (values
  ('lift','residential'),('lift','commercial'), ('power_backup','residential'),('power_backup','commercial'),
  ('security','residential'),('security','commercial'),('security','land'), ('cctv','residential'),('cctv','commercial'),
  ('gated_community','residential'),('gated_community','land'), ('clubhouse','residential'), ('swimming_pool','residential'),
  ('gym','residential'),('gym','commercial'), ('garden','residential'), ('play_area','residential'),
  ('visitor_parking','residential'),('visitor_parking','commercial'), ('fire_safety','residential'),('fire_safety','commercial'),
  ('intercom','residential'),('intercom','commercial'), ('rainwater_harvesting','residential'),('rainwater_harvesting','land'),
  ('air_conditioning','residential'),('air_conditioning','commercial'), ('water_supply','residential'),('water_supply','commercial'),
  ('internet','residential'),('internet','commercial'), ('piped_gas','residential'), ('modular_kitchen','residential'), ('wardrobes','residential'),
  ('reception','commercial'), ('conference_room','commercial'), ('cafeteria','commercial'), ('loading_dock','commercial'), ('service_lift','commercial'),
  ('boundary_wall','land'), ('road_access','land'), ('electricity_connection','land'), ('water_connection','land'), ('drainage','land')
) as x(a, c) join amenities a on a.code = x.a join property_categories c on c.code = x.c;

-- ---------- Geography: India, states/UTs, major cities, starter localities (decision D3, assumption A1) ----------
insert into countries (code, name) values ('IN','India');
insert into states (country_id, code, name)
select (select id from countries where code = 'IN'), s.code, s.name from (values
  ('IN-AP','Andhra Pradesh'),('IN-AR','Arunachal Pradesh'),('IN-AS','Assam'),('IN-BR','Bihar'),('IN-CT','Chhattisgarh'),
  ('IN-GA','Goa'),('IN-GJ','Gujarat'),('IN-HR','Haryana'),('IN-HP','Himachal Pradesh'),('IN-JH','Jharkhand'),
  ('IN-KA','Karnataka'),('IN-KL','Kerala'),('IN-MP','Madhya Pradesh'),('IN-MH','Maharashtra'),('IN-MN','Manipur'),
  ('IN-ML','Meghalaya'),('IN-MZ','Mizoram'),('IN-NL','Nagaland'),('IN-OR','Odisha'),('IN-PB','Punjab'),
  ('IN-RJ','Rajasthan'),('IN-SK','Sikkim'),('IN-TN','Tamil Nadu'),('IN-TG','Telangana'),('IN-TR','Tripura'),
  ('IN-UP','Uttar Pradesh'),('IN-UT','Uttarakhand'),('IN-WB','West Bengal'),
  ('IN-AN','Andaman and Nicobar Islands'),('IN-CH','Chandigarh'),('IN-DH','Dadra and Nagar Haveli and Daman and Diu'),
  ('IN-DL','Delhi'),('IN-JK','Jammu and Kashmir'),('IN-LA','Ladakh'),('IN-LD','Lakshadweep'),('IN-PY','Puducherry')
) as s(code, name);

insert into cities (state_id, name)
select st.id, c.name from (values
  ('IN-RJ','Jaipur'),('IN-DL','New Delhi'),('IN-UP','Noida'),('IN-HR','Gurugram'),('IN-MH','Mumbai'),('IN-MH','Pune'),
  ('IN-KA','Bengaluru'),('IN-TG','Hyderabad'),('IN-TN','Chennai'),('IN-WB','Kolkata'),('IN-GJ','Ahmedabad'),('IN-UP','Lucknow')
) as c(st, name) join states st on st.code = c.st;

insert into localities (city_id, name)
select ci.id, l.name from (values
  ('Jaipur','Raja Park'),('Jaipur','Adarsh Nagar'),('Jaipur','Malviya Nagar'),('Jaipur','Mansarovar'),('Jaipur','Vaishali Nagar'),
  ('Jaipur','C-Scheme'),('Jaipur','Jagatpura'),('Jaipur','Tonk Road'),('Jaipur','Ajmer Road'),('Jaipur','Sodala'),('Jaipur','Shyam Nagar'),
  ('Jaipur','Jhotwara'),('Jaipur','Vidhyadhar Nagar'),('Jaipur','Bani Park'),('Jaipur','Civil Lines'),('Jaipur','Bapu Nagar'),
  ('Jaipur','Lal Kothi'),('Jaipur','Gopalpura'),('Jaipur','Durgapura'),('Jaipur','Sanganer'),('Jaipur','Pratap Nagar'),
  ('Jaipur','Sitapura'),('Jaipur','Nirman Nagar'),('Jaipur','Sirsi Road'),('Jaipur','Jawahar Nagar'),
  ('New Delhi','Connaught Place'),('New Delhi','Saket'),('New Delhi','Vasant Kunj'),('New Delhi','Dwarka'),('New Delhi','Rohini'),
  ('New Delhi','Lajpat Nagar'),('New Delhi','Greater Kailash'),('New Delhi','Hauz Khas'),('New Delhi','Karol Bagh'),('New Delhi','Janakpuri'),
  ('New Delhi','Mayur Vihar'),('New Delhi','Pitampura'),('New Delhi','Defence Colony'),('New Delhi','Rajouri Garden'),('New Delhi','Preet Vihar'),
  ('Noida','Sector 18'),('Noida','Sector 62'),('Noida','Sector 50'),('Noida','Sector 137'),('Noida','Sector 75'),('Noida','Sector 44'),
  ('Noida','Sector 150'),('Noida','Sector 15'),('Noida','Sector 128'),('Noida','Noida Extension'),
  ('Gurugram','DLF Phase 1'),('Gurugram','DLF Phase 2'),('Gurugram','DLF Phase 3'),('Gurugram','DLF Phase 4'),('Gurugram','DLF Phase 5'),
  ('Gurugram','Sohna Road'),('Gurugram','Golf Course Road'),('Gurugram','Golf Course Extension Road'),('Gurugram','Sector 56'),
  ('Gurugram','Sector 57'),('Gurugram','South City'),('Gurugram','Sushant Lok'),('Gurugram','Cyber City'),('Gurugram','Palam Vihar'),
  ('Mumbai','Andheri West'),('Mumbai','Andheri East'),('Mumbai','Bandra West'),('Mumbai','Powai'),('Mumbai','Goregaon'),('Mumbai','Malad'),
  ('Mumbai','Borivali'),('Mumbai','Juhu'),('Mumbai','Worli'),('Mumbai','Lower Parel'),('Mumbai','Chembur'),('Mumbai','Ghatkopar'),
  ('Mumbai','Mulund'),('Mumbai','Colaba'),('Mumbai','Dadar'),('Mumbai','Kandivali'),
  ('Pune','Kothrud'),('Pune','Baner'),('Pune','Hinjewadi'),('Pune','Wakad'),('Pune','Kharadi'),('Pune','Viman Nagar'),('Pune','Hadapsar'),
  ('Pune','Aundh'),('Pune','Koregaon Park'),('Pune','Magarpatta'),('Pune','Pimple Saudagar'),('Pune','Shivaji Nagar'),('Pune','Undri'),
  ('Bengaluru','Whitefield'),('Bengaluru','Koramangala'),('Bengaluru','Indiranagar'),('Bengaluru','HSR Layout'),('Bengaluru','Electronic City'),
  ('Bengaluru','Marathahalli'),('Bengaluru','Jayanagar'),('Bengaluru','JP Nagar'),('Bengaluru','Hebbal'),('Bengaluru','Yelahanka'),
  ('Bengaluru','Bellandur'),('Bengaluru','Sarjapur Road'),('Bengaluru','Malleshwaram'),('Bengaluru','BTM Layout'),('Bengaluru','Banashankari'),
  ('Hyderabad','Gachibowli'),('Hyderabad','HITEC City'),('Hyderabad','Madhapur'),('Hyderabad','Kondapur'),('Hyderabad','Banjara Hills'),
  ('Hyderabad','Jubilee Hills'),('Hyderabad','Kukatpally'),('Hyderabad','Manikonda'),('Hyderabad','Begumpet'),('Hyderabad','Miyapur'),
  ('Hyderabad','Secunderabad'),('Hyderabad','Kompally'),('Hyderabad','Nallagandla'),
  ('Chennai','Anna Nagar'),('Chennai','T Nagar'),('Chennai','Adyar'),('Chennai','Velachery'),('Chennai','OMR'),('Chennai','Porur'),
  ('Chennai','Nungambakkam'),('Chennai','Mylapore'),('Chennai','Tambaram'),('Chennai','Sholinganallur'),('Chennai','Besant Nagar'),
  ('Chennai','Guindy'),
  ('Kolkata','Salt Lake'),('Kolkata','New Town'),('Kolkata','Ballygunge'),('Kolkata','Park Street'),('Kolkata','Alipore'),
  ('Kolkata','Behala'),('Kolkata','Tollygunge'),('Kolkata','Rajarhat'),('Kolkata','Garia'),('Kolkata','Dum Dum'),('Kolkata','EM Bypass'),
  ('Ahmedabad','Satellite'),('Ahmedabad','Bodakdev'),('Ahmedabad','Prahlad Nagar'),('Ahmedabad','SG Highway'),('Ahmedabad','Vastrapur'),
  ('Ahmedabad','Navrangpura'),('Ahmedabad','Thaltej'),('Ahmedabad','Bopal'),('Ahmedabad','Gota'),('Ahmedabad','Maninagar'),
  ('Ahmedabad','Chandkheda'),
  ('Lucknow','Gomti Nagar'),('Lucknow','Hazratganj'),('Lucknow','Indira Nagar'),('Lucknow','Aliganj'),('Lucknow','Jankipuram'),
  ('Lucknow','Mahanagar'),('Lucknow','Aashiana'),('Lucknow','Vibhuti Khand'),('Lucknow','Sushant Golf City'),('Lucknow','Chinhat'),
  ('Lucknow','Rajajipuram')
) as l(city, name) join cities ci on ci.name = l.city;
