"""Fetch pinned research matrices and World Bank GDP; publish only after validation."""
import csv, hashlib, io, json, math, time, urllib.request
from datetime import datetime, timezone
from pathlib import Path

PIN = "ee4942f580c8ac70e4d09663167d8d19eac7df6c"
BASE = f"https://raw.githubusercontent.com/AdamSzava/BISNetworkData/{PIN}/"
GDP_URL = "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?date=2001:2015&format=json&per_page=20000"
META_URL = "https://api.worldbank.org/v2/country?format=json&per_page=400"
AGG = {"European Banks","Offshore Centers","International Organizations","Unallocated","Banks"}
ALIASES = {"Central African Rep":"Central African Republic","Hong Kong":"Hong Kong SAR","Macau":"Macau SAR","Taiwan":"Chinese Taipei","Taiwan, China":"Chinese Taipei","South Korea":"Korea","Western Samoa":"Samoa","Macedonia":"North Macedonia","Macedonia, FYR":"North Macedonia","Slovak Republic":"Slovakia","Palestinian Autonomy":"Palestinian Territory","St.Helena":"St. Helena","Swaziland":"Eswatini","Surinam":"Suriname","Czech Republic":"Czechia","Turkey":"Türkiye"}
WB = {"Czechia":"CZE","Slovakia":"SVK","Korea":"KOR","North Korea":"PRK","China":"CHN","Hong Kong SAR":"HKG","Macau SAR":"MAC","Palestinian Territory":"PSE","Congo":"COG","Congo Democratic Republic":"COD","Cote d'Ivoire":"CIV","Cape Verde":"CPV","Egypt":"EGY","Iran":"IRN","Iraq":"IRQ","Kyrgyz Republic":"KGZ","Laos":"LAO","Russia":"RUS","Syria":"SYR","Yemen":"YEM","Venezuela":"VEN","Bolivia":"BOL","Gambia":"GMB","Bahamas":"BHS","Brunei":"BRN","Vietnam":"VNM","Comoros Islands":"COM","Micronesia":"FSM","Timor Leste":"TLS","St. Lucia":"LCA","St. Vincent":"VCT","Türkiye":"TUR","Tanzania":"TZA","Curacao":"CUW","Sint Maarten":"SXM","Eswatini":"SWZ","North Macedonia":"MKD","United States":"USA","United Kingdom":"GBR"}
G20 = {"Argentina","Australia","Brazil","Canada","China","France","Germany","India","Indonesia","Italy","Japan","Mexico","Russia","Saudi Arabia","South Africa","Korea","Türkiye","United Kingdom","United States"}
EUROPE = set("Austria|Belgium|Denmark|Finland|France|Germany|Ireland|Andorra|Greece|Iceland|Italy|Liechtenstein|Luxembourg|Netherlands|Norway|Portugal|Spain|Sweden|Switzerland|United Kingdom|Vatican|Cyprus|Malta|Gibraltar|Guernsey|Jersey|Isle of Man".split("|"))
ECA = set("Albania|Belarus|Bosnia and Herzegovina|Bulgaria|Croatia|Czechia|Estonia|Hungary|Latvia|Lithuania|North Macedonia|Moldova|Montenegro|Poland|Romania|Russia|Serbia|Slovakia|Slovenia|Türkiye|Ukraine|Armenia|Azerbaijan|Georgia|Kazakhstan|Kyrgyz Republic|Tajikistan|Turkmenistan|Uzbekistan".split("|"))
MIDDLE = set("Bahrain|Iran|Iraq|Israel|Jordan|Kuwait|Lebanon|Oman|Palestinian Territory|Qatar|Saudi Arabia|Syria|United Arab Emirates|Yemen".split("|"))
DEV = {"Australia","New Zealand","Japan","United States","Canada"}
def download(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"BankingNetworkResearch/1.0"}),timeout=60) as r:
                return r.read()
        except Exception:
            if attempt == 3: raise
            time.sleep(2**attempt)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def canonical(name): return ALIASES.get(name.strip(),name.strip())
def parse(raw):
    rows=list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))
    raw_names=[x.strip() for x in rows[0][1:]]
    if len(raw_names)!=len(set(raw_names)): raise ValueError("Duplicate raw column labels")
    by={}
    for row in rows[1:]:
        if not row or not any(row): continue
        name=row[0].strip()
        if len(row)!=len(raw_names)+1: raise ValueError(f"Ragged row {name}")
        if name in by: raise ValueError(f"Duplicate raw row {name}")
        by[name]=row[1:]
    if set(by)!=set(raw_names): raise ValueError("Non-square or inconsistent labels")
    groups={}
    for j,name in enumerate(raw_names):
        groups.setdefault(canonical(name),[]).append((name,j))
    keep=[x for x in groups if x not in AGG]
    index={x:i for i,x in enumerate(keep)}
    edges=[]; missing=0; negative=0; diagonal=0; zeros=0; removed=0; conflicts=[]; duplicate_cells=0
    alias_groups={k:[a for a,j in v] for k,v in groups.items() if len(v)>1}
    for a,aa in groups.items():
        for b,bb in groups.items():
            if a not in index or b not in index:
                removed+=len(aa)*len(bb); continue
            values=[]
            for orig_a,_ in aa:
                for _,j in bb:
                    val=by[orig_a][j].strip()
                    if val in ("","NA","N/A","..","-"):
                        values.append(None); continue
                    v=float(val)
                    if not math.isfinite(v): raise ValueError("Non-finite observation")
                    values.append(v)
            if len(values)>1:
                if len(set(values))!=1:
                    conflicts.append({"debtor":a,"creditor":b,"source_values":values}); continue
                duplicate_cells+=len(values)-1
            v=values[0]
            if v is None: missing+=1; continue
            if v<0: negative+=1; continue
            if a==b:
                diagonal+=int(v!=0); continue
            if v==0: zeros+=1; continue
            edges.append([index[a],index[b],v])
    if not edges: raise ValueError("No positive observed exposures")
    return keep,edges,dict(missing=missing,negative_excluded=negative,nonzero_diagonal_excluded=diagonal,explicit_zero=zeros,aggregate_cells_removed=removed,alias_groups=alias_groups,identical_alias_cells_collapsed=duplicate_cells,alias_conflicting_cells=conflicts)
def region(name, wb_region):
    if name in EUROPE: return "Europe"
    if name in ECA: return "Eastern Europe and Central Asia"
    if name in MIDDLE: return "Middle East"
    if name in DEV: return "Oceania and Developed Economies"
    if wb_region in ("Sub-Saharan Africa","Middle East & North Africa") and name not in MIDDLE: return "Africa"
    if wb_region in ("East Asia & Pacific","South Asia") or name in {"Chinese Taipei","British Overseas Territories","US Pacific Islands","Wallis/Futuna"}: return "Asia-Pacific"
    if wb_region=="Latin America & Caribbean": return "Latin America and Caribbean"
    return "Unclassified"
def main():
    meta_raw=download(META_URL); gdp_raw=download(GDP_URL)
    countries=json.loads(meta_raw)[1]
    if not countries: raise ValueError("No country metadata")
    lookup={x["name"].casefold():x["id"] for x in countries if x["region"]["id"]!="NA"}
    metadata={x["id"]:x for x in countries}
    valid_codes={x["id"] for x in countries if x["region"]["id"]!="NA"}
    iso2={x["iso2Code"]:x["id"] for x in countries if x["id"] in valid_codes}
    conflicts=set(); excluded_gdp=0; duplicate_gdp=0
    vals={}
    for row in json.loads(gdp_raw)[1]:
        code=row["countryiso3code"] or iso2.get(row["country"]["id"])
        if code not in valid_codes:
            excluded_gdp+=1; continue
        k=(code,row["date"])
        if row["value"] is None: continue
        v=float(row["value"])
        if not math.isfinite(v) or v<0: raise ValueError("Invalid GDP")
        if k in conflicts: continue
        if k in vals:
            if vals[k]!=v:
                conflicts.add(k); vals.pop(k)
            else: duplicate_gdp+=1
            continue
        vals[k]=v
    periods=[]; sources=[]; all_names=set(); total=0; missing_gdp=0
    for y in range(2001,2016):
        for qi,m in enumerate(("Mar","Jun","Sep","Dec"),1):
            q=f"{y} Q{qi}"
            if y==2015 and qi>2:
                periods.append({"quarter":q,"available":False,"reason":"Absent from pinned research repository"}); continue
            url=BASE+f"{y}%20{m}.csv"
            raw=download(url)
            try: names,edges,quality=parse(raw)
            except ValueError as e: raise ValueError(f"{q}: {e}") from e
            print(f"{q}: {len(names)} countries, {len(edges)} positive edges",flush=True)
            all_names.update(names); total+=len(edges)
            nodes=[]
            for name in names:
                code=WB.get(name,lookup.get(name.casefold()))
                info=metadata.get(code,{})
                val=vals.get((code,str(y)))
                missing_gdp+=int(val is None)
                nodes.append({"name":name,"region":region(name,info.get("region",{}).get("value","")),"g20":name in G20,"gdp":None if val is None else val/4e9,"iso3":code})
            periods.append({"quarter":q,"available":True,"nodes":nodes,"edges":edges})
            sources.append({"quarter":q,"url":url,"sha256":sha(raw),"countries":len(names),"positive_edges":len(edges),"claims_usd_m":sum(e[2] for e in edges),**quality})
    if len(sources)!=58: raise ValueError("Incomplete source coverage")
    provenance={"schema":1,"retrieved_at":datetime.now(timezone.utc).isoformat(),"source_commit":PIN,"quarters":len(sources),"requested_quarters":60,"missing_quarters":["2015 Q3","2015 Q4"],"coverage":"2001 Q1–2015 Q2","unique_countries":len(all_names),"positive_edge_observations":total,"missing_gdp_country_quarters":missing_gdp,"gdp_conflicting_keys":[list(x) for x in sorted(conflicts)],"gdp_duplicate_identical":duplicate_gdp,"gdp_non_country_records_excluded":excluded_gdp,"matrix_sources":sources,"gdp_source":{"url":GDP_URL,"sha256":sha(gdp_raw)},"metadata_source":{"url":META_URL,"sha256":sha(meta_raw)},"source_license":"Research repository has no declared license; numerical observations attributed to BIS and research authors; review applicable data terms before reuse.","policies":"Positive observed off-diagonal claims only. Explicit source zeros are absent edges; missing and negative cells excluded and counted, not imputed. GDP aggregates/unmatched codes excluded; conflicting GDP keys are recorded and left null, identical duplicates counted. Missing GDP remains null. Identical alias cells collapsed without summing; conflicting alias cells excluded and listed with source values. Country names harmonized conservatively; historical territories retained. Unmapped regional entries appear in All Countries and size-based scopes."}
    out=Path("site/data"); out.mkdir(parents=True,exist_ok=True)
    data={"schema":1,"units":"USD millions","periods":periods,"provenance":provenance}
    temp=out/"network.tmp"
    temp.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf-8")
    temp.replace(out/"network.json")
    (out/"provenance.json").write_text(json.dumps(provenance,indent=2,ensure_ascii=False),encoding="utf-8")
    print(json.dumps({k:v for k,v in provenance.items() if k!="matrix_sources"},ensure_ascii=False))
if __name__=="__main__": main()
