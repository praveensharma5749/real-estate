-- CHG-002 BR-003: keep enough precision (in sq ft) that areas entered in sq m, sq yd or acres reload exactly.
alter table listing_specifications
  alter column built_up_area type numeric(16,4), alter column carpet_area type numeric(16,4),
  alter column super_built_up_area type numeric(16,4), alter column plot_area type numeric(16,4);
