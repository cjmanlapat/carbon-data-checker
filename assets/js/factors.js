/* =====================================================================
   Emission factor library
   ---------------------------------------------------------------------
   All values are kg CO2e per base unit, unless the note says otherwise.

   Main source:
     UK Government GHG Conversion Factors for Company Reporting 2026
     (Department for Energy Security and Net Zero, flat file revised July 2026)
     https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026
     "ref" = the factor ID in the official flat file, so every number can be traced.

   Philippine grid electricity:
     Department of Energy, National Grid Emission Factor (NGEF) 2019–2021,
     simple operating margin, published in the Philippine Energy Plan 2023–2050, Vol. III, Table 7.
     Values are in t CO2/MWh, which is the same number in kg CO2/kWh.

   To add a factor: copy one entry, give it a new id, and fill in every field.
   ===================================================================== */
window.FACTOR_LIBRARY = {
  version: "2026.1",
  updated: "2026-12-13",
  sources: {
    desnz2026: {
      name: "UK Government GHG Conversion Factors 2026 (DESNZ)",
      url: "https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026"
    },
    doeNgef: {
      name: "Philippine DOE National Grid Emission Factor 2019–2021 (PEP 2023–2050 Vol. III, Table 7)",
      url: "https://legacy.doe.gov.ph/sites/default/files/pdf/pep/PEP%202023-2050%20Vol.%20III_0.pdf"
    }
  },
  activities: [
    /* ---------------- Scope 1: direct ---------------- */
    { id: "natural_gas_kwh", label: "Natural gas (kWh)", group: "Fuels", scope: 1, unit: "kWh", dim: "energy", factor: 0.18231, source: "desnz2026", ref: "1_100_1004_6_1", note: "Gross calorific value (gross CV)." },
    { id: "natural_gas_m3", label: "Natural gas (volume)", group: "Fuels", scope: 1, unit: "m3", dim: "volume", factor: 2.02633, source: "desnz2026", ref: "1_100_1004_1_1" },
    { id: "diesel", label: "Diesel", group: "Fuels", scope: 1, unit: "litres", dim: "volume", factor: 2.58354, source: "desnz2026", ref: "1_101_1011_8_1", note: "Average biofuel blend. Use for generators and company vehicles." },
    { id: "petrol", label: "Petrol / gasoline", group: "Fuels", scope: 1, unit: "litres", dim: "volume", factor: 2.075, source: "desnz2026", ref: "1_101_1017_8_1", note: "Average biofuel blend." },
    { id: "lpg", label: "LPG", group: "Fuels", scope: 1, unit: "litres", dim: "volume", factor: 1.55713, source: "desnz2026", ref: "1_100_1003_8_1" },
    { id: "refrigerant_r410a", label: "Refrigerant leak: R410A", group: "Refrigerants", scope: 1, unit: "kg", dim: "mass", factor: 1924, source: "desnz2026", ref: "3_201_2156_3_1", note: "Amount = kg of refrigerant topped up or lost." },
    { id: "refrigerant_r32", label: "Refrigerant leak: R32", group: "Refrigerants", scope: 1, unit: "kg", dim: "mass", factor: 677, source: "desnz2026", ref: "3_200_2012_3_1", note: "HFC-32. Amount = kg topped up or lost." },
    { id: "refrigerant_r134a", label: "Refrigerant leak: R134a", group: "Refrigerants", scope: 1, unit: "kg", dim: "mass", factor: 1300, source: "desnz2026", ref: "3_200_2024_3_1", note: "HFC-134a. Amount = kg topped up or lost." },

    /* ---------------- Scope 2: purchased electricity ---------------- */
    { id: "electricity_ph_luzon_visayas", label: "Electricity: Philippines (Luzon–Visayas grid)", group: "Electricity", scope: 2, unit: "kWh", dim: "energy", factor: 0.6935, source: "doeNgef", ref: "NGEF 2019–2021, simple OM, Luzon–Visayas", note: "CO2 only. Location-based." },
    { id: "electricity_ph_mindanao", label: "Electricity: Philippines (Mindanao grid)", group: "Electricity", scope: 2, unit: "kWh", dim: "energy", factor: 0.85223, source: "doeNgef", ref: "NGEF 2019–2021, simple OM, Mindanao", note: "CO2 only. Location-based." },
    { id: "electricity_uk", label: "Electricity: UK grid", group: "Electricity", scope: 2, unit: "kWh", dim: "energy", factor: 0.13096, source: "desnz2026", ref: "7_400_4000_5_1", note: "Location-based." },

    /* ---------------- Scope 3: value chain ---------------- */
    { id: "electricity_uk_td", label: "UK electricity: transmission & distribution losses", group: "Electricity", scope: 3, unit: "kWh", dim: "energy", factor: 0.01299, source: "desnz2026", ref: "13_402_4000_5_1", note: "Enter the same kWh as your UK electricity use." },
    { id: "water_supply", label: "Water supply", group: "Water", scope: 3, unit: "m3", dim: "volume", factor: 0.1913, source: "desnz2026", ref: "17_404_4005_1_1" },
    { id: "water_treatment", label: "Wastewater treatment", group: "Water", scope: 3, unit: "m3", dim: "volume", factor: 0.17088, source: "desnz2026", ref: "18_405_4006_1_1" },
    { id: "waste_general_landfill", label: "General waste to landfill", group: "Waste", scope: 3, unit: "tonnes", dim: "mass", factor: 520.58023, source: "desnz2026", ref: "20_507_5313_15_1", note: "Commercial and industrial waste." },
    { id: "waste_general_recycled", label: "General waste recycled", group: "Waste", scope: 3, unit: "tonnes", dim: "mass", factor: 4.65358, source: "desnz2026", ref: "20_507_5310_15_1", note: "Commercial and industrial waste, closed-loop." },
    { id: "waste_general_incinerated", label: "General waste incinerated", group: "Waste", scope: 3, unit: "tonnes", dim: "mass", factor: 4.65358, source: "desnz2026", ref: "20_507_5311_15_1", note: "Commercial and industrial waste, combustion." },
    { id: "flight_domestic", label: "Flight: domestic", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.22928, source: "desnz2026", ref: "21_316_3160_11_1", note: "Average passenger, with radiative forcing (RF). UK domestic factor, used as a proxy." },
    { id: "flight_short_haul", label: "Flight: short-haul", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.12786, source: "desnz2026", ref: "21_316_3162_11_1", note: "Average passenger, with RF." },
    { id: "flight_long_haul", label: "Flight: long-haul", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.15282, source: "desnz2026", ref: "21_316_3168_11_1", note: "Average passenger, with RF." },
    { id: "flight_international", label: "Flight: international (non-UK)", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.14253, source: "desnz2026", ref: "21_316_3178_11_1", note: "Average passenger, with RF. For flights that don't start or end in the UK." },
    { id: "rail", label: "Rail", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.03092, source: "desnz2026", ref: "25_315_3147_11_1", note: "National rail." },
    { id: "bus", label: "Bus", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.10151, source: "desnz2026", ref: "25_314_3145_11_1", note: "Average local bus." },
    { id: "taxi", label: "Taxi", group: "Business travel", scope: 3, unit: "passenger.km", dim: "pdistance", factor: 0.14861, source: "desnz2026", ref: "25_313_3141_11_1", note: "Regular taxi." },
    { id: "car_average", label: "Car (average, fuel unknown)", group: "Business travel", scope: 3, unit: "km", dim: "distance", factor: 0.16591, source: "desnz2026", ref: "25_301_3074_4_1", note: "Vehicle km, not passenger km." },
    { id: "hotel_philippines", label: "Hotel stay: Philippines", group: "Business travel", scope: 3, unit: "room-nights", dim: "nights", factor: 54.3, source: "desnz2026", ref: "29_600_4038_13_1" },
    { id: "hotel_uk", label: "Hotel stay: UK", group: "Business travel", scope: 3, unit: "room-nights", dim: "nights", factor: 10.4, source: "desnz2026", ref: "29_600_4000_13_1" },
    { id: "homeworking", label: "Homeworking", group: "Employees", scope: 3, unit: "FTE hours", dim: "hours", factor: 0.32393, source: "desnz2026", ref: "32_603_9999_12_1", note: "Office equipment + heating, per full-time-equivalent working hour." }
  ]
};

/* ---------------------------------------------------------------------
   Units. "k" = how many of the dimension's reference unit one of this unit is.
   Reference units: energy kWh, volume litres, mass kg, distance km,
   passenger distance passenger.km, nights room-nights, hours FTE hours.
   --------------------------------------------------------------------- */
window.UNIT_LIBRARY = {
  "kWh": { dim: "energy", k: 1, aliases: ["kwh", "kilowatthour", "kilowatthours"] },
  "MWh": { dim: "energy", k: 1000, aliases: ["mwh", "megawatthour", "megawatthours"] },
  "GJ": { dim: "energy", k: 277.7777778, aliases: ["gj", "gigajoule", "gigajoules"] },
  "therms": { dim: "energy", k: 29.3071, aliases: ["therm", "therms"] },
  "litres": { dim: "volume", k: 1, aliases: ["l", "litre", "litres", "liter", "liters", "lt", "ltr"] },
  "m3": { dim: "volume", k: 1000, aliases: ["m3", "m³", "cubicmetre", "cubicmetres", "cubicmeter", "cubicmeters", "cum", "cbm"] },
  "megalitres": { dim: "volume", k: 1000000, aliases: ["megalitre", "megalitres", "megaliter", "megaliters"] },
  "US gallons": { dim: "volume", k: 3.785411784, aliases: ["gal", "gallon", "gallons", "usgal", "usgallon", "usgallons"] },
  "UK gallons": { dim: "volume", k: 4.54609, aliases: ["ukgal", "ukgallon", "ukgallons", "impgal", "imperialgallon", "imperialgallons"] },
  "kg": { dim: "mass", k: 1, aliases: ["kg", "kgs", "kilogram", "kilograms"] },
  "tonnes": { dim: "mass", k: 1000, aliases: ["t", "tonne", "tonnes", "ton", "tons", "metricton", "metrictons", "mt"] },
  "lb": { dim: "mass", k: 0.45359237, aliases: ["lb", "lbs", "pound", "pounds"] },
  "km": { dim: "distance", k: 1, aliases: ["km", "kms", "kilometre", "kilometres", "kilometer", "kilometers"] },
  "miles": { dim: "distance", k: 1.609344, aliases: ["mi", "mile", "miles"] },
  "passenger.km": { dim: "pdistance", k: 1, aliases: ["passengerkm", "pkm", "paxkm"] },
  "passenger.miles": { dim: "pdistance", k: 1.609344, aliases: ["passengermiles", "passengermile", "pmi", "paxmiles"] },
  "room-nights": { dim: "nights", k: 1, aliases: ["roomnight", "roomnights", "night", "nights"] },
  "FTE hours": { dim: "hours", k: 1, aliases: ["ftehour", "ftehours", "hour", "hours", "hr", "hrs"] }
};
