-- CHG-002 LST-004: where the map opens when a city is chosen (approximate city centres).
alter table cities add column centre_lat double precision, add column centre_lng double precision;
update cities c set centre_lat = v.lat, centre_lng = v.lng from (values
  ('Jaipur', 26.9124, 75.7873), ('New Delhi', 28.6139, 77.2090), ('Noida', 28.5355, 77.3910), ('Gurugram', 28.4595, 77.0266),
  ('Mumbai', 19.0760, 72.8777), ('Pune', 18.5204, 73.8567), ('Bengaluru', 12.9716, 77.5946), ('Hyderabad', 17.3850, 78.4867),
  ('Chennai', 13.0827, 80.2707), ('Kolkata', 22.5726, 88.3639), ('Ahmedabad', 23.0225, 72.5714), ('Lucknow', 26.8467, 80.9462)
) as v(name, lat, lng) where c.name = v.name;
