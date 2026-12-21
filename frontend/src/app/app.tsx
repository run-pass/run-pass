import * as React from "react";
import { useEffect, useState } from "react";
import { Button, Col, Container, FormControl, InputGroup, Row } from "react-bootstrap";
import Select from "react-select";
import { ADULT_SERIES, JUNIOR_SERIES, MAX_LOCATIONS, sortByDistanceFromMe } from "./parkruns";
import "./darkmode.css";
import { API_BASE } from "../apiBase";

export function App() {
    const [parkRunId, setParkRunId] = useState("");
    const [name, setName] = useState("");
    const [locationsWithProximity, setLocationsWithProximity] = useState(undefined);
    const [selectedLocations, setSelectedLocations] = useState([]);
    const [isLoadingLocations, setIsLoadingLocations] = useState(false);
    const [remoteLocations, setRemoteLocations] = useState(undefined);
    const [isLocating, setIsLocating] = useState(false);
    const [locationError, setLocationError] = useState("");

    useEffect(() => {
        async function fetchLocations() {
            setIsLoadingLocations(true);
            try {
                const res = await fetch(`${API_BASE}/events.json`);
                if (!res.ok) throw new Error("Failed to fetch remote events.json");
                const data = await res.json();
                // Use data.events.features if present, else fallback
                if (data && data.events && Array.isArray(data.events.features)) {
                    setRemoteLocations(data.events.features);
                } else {
                    throw new Error("Unexpected events.json format");
                }
            } catch (e) {
                console.error("Error fetching run locations:", e);
            } finally {
                setIsLoadingLocations(false);
            }
        }
        fetchLocations();
    }, []);

    // Use remoteLocations only; do not fallback to local asset
    const locations = locationsWithProximity || (remoteLocations ? remoteLocations.sort((a, b) => (a.properties.EventShortName > b.properties.EventShortName ? 1 : -1)) : []);

    // Resolves to undefined, with a message on the page, if we can't locate them.
    const sortByNearest = async () => {
        if (locationsWithProximity) {
            return locationsWithProximity;
        }

        setIsLocating(true);
        setLocationError("");
        try {
            const nearest = await sortByDistanceFromMe(remoteLocations);
            setLocationsWithProximity(nearest);
            return nearest;
        } catch (e) {
            console.error("Error getting location:", e);
            setLocationError("We couldn't get your location. Allow location access for this site and try again, or choose your parkruns from the list below.");
            return undefined;
        } finally {
            setIsLocating(false);
        }
    }

    const selectNearest = async (seriesId: number) => {
        const nearest = await sortByNearest();

        if (nearest) {
            setSelectedLocations(nearest.filter(loc => loc.properties.seriesid === seriesId).slice(0, MAX_LOCATIONS));
        }
    }

    const goToPass = () => {
        const locations: string = selectedLocations.map(d => d.properties.eventname).join("&locations=");
        console.log(`${API_BASE}/passbook?barcode=A${parkRunId}` + (name ? `&name=${name}` : "") + (locations ? `&locations=${locations}` : ""))
        window.location.href = `${API_BASE}/passbook?barcode=A${parkRunId}` + (name ? `&name=${name}` : "") + (locations ? `&locations=${locations}` : "")
    }

    // Custom styles for react-select to support dark mode
    const selectStyles = {
        control: (provided, state) => ({
            ...provided,
            backgroundColor: state.isFocused ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? '#181a1b' : '#fff') : (window.matchMedia('(prefers-color-scheme: dark)').matches ? '#181a1b' : '#fff'),
            color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222',
            borderColor: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#444' : '#ccc',
            boxShadow: state.isFocused ? '0 0 0 2px #2563eb' : provided.boxShadow,
        }),
        menu: (provided) => ({
            ...provided,
            backgroundColor: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#23272a' : '#fff',
            color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222',
        }),
        option: (provided, state) => ({
            ...provided,
            backgroundColor: state.isSelected
                ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? '#2563eb' : '#e0e7ff')
                : state.isFocused
                    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? '#2d3748' : '#f3f4f6')
                    : (window.matchMedia('(prefers-color-scheme: dark)').matches ? '#23272a' : '#fff'),
            color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222',
        }),
        multiValue: (provided) => ({
            ...provided,
            backgroundColor: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#2d3748' : '#e5e7eb',
            color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222',
        }),
        multiValueLabel: (provided) => ({
            ...provided,
            color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222',
        }),
        multiValueRemove: (provided) => ({
            ...provided,
            color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222',
            ':hover': {
                backgroundColor: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#444' : '#cbd5e1',
                color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#fff' : '#222',
            },
        }),
    };

    return (
        <div className="App">
            <Container>
                <Row style={{ marginBottom: "10px", marginTop: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        <h2>🏃 getrunpass.com</h2>
                    </Col>
                </Row>
                <Row style={{ marginBottom: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        parkrun now <a target="_blank" href="https://blog.parkrun.com/uk/2021/11/22/scanning-from-mobile-devices/">accepts digital barcodes</a>. This app allows you to create a pass for your iPhone that has your parkrun barcode on it. If you have an issues or feedback, please <a target="_blank" href="https://github.com/run-pass/run-pass/issues/new">create an issue on github</a> or <a target="_blank" href="mailto:billy.trend@gmail.com">send me an email</a>.
                    </Col>
                </Row>
                <Row style={{ marginBottom: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        <b>Required step:</b> please enter your parkrun ID number. This is the number that appears after the letter "A" below your barcode. If you can't find it, parkrun has <a target="_blank" href="https://support.parkrun.com/hc/en-us/articles/205632182-2-1-How-do-I-access-my-parkrun-profile">instructions</a>.
                    </Col>
                </Row>
                <Row>
                    <Col sm={{ span: 12 }}>
                        <InputGroup className="mb-3">
                            <InputGroup.Text id="basic-addon1">A-</InputGroup.Text>
                            <FormControl
                                value={parkRunId}
                                onChange={(e) => setParkRunId(e.target.value.replace(/\D/g, ''))}
                                placeholder="parkrun ID (omit the A)"
                                aria-label="parkrun ID"
                                aria-describedby="basic-addon1"
                                inputMode="numeric"
                            />
                        </InputGroup>

                    </Col>
                </Row>
                <Row style={{ marginBottom: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        <b>Optional step:</b> you may enter a name to be shown on the pass. Useful if you need to store multiple passes on one phone.
                    </Col>
                </Row>
                <Row>
                    <Col sm={{ span: 12 }}>
                        <InputGroup className="mb-3">
                            <FormControl
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Name"
                                aria-label="name"
                                aria-describedby="basic-addon1"
                            />

                        </InputGroup>

                    </Col>
                </Row>
                <Row style={{ marginBottom: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        <b>Optional step:</b> passbook allows you to set up to 10 relevant locations which will cause the pass to show up on your homescreen when you are near that location. If you would like this functionality please add up to 10 parkruns to your pass.
                    </Col>
                </Row>
                {navigator.geolocation && (
                    <Row style={{ marginBottom: "10px" }}>
                        <Col sm={{ span: 12 }}>
                            <Button
                                disabled={!remoteLocations || isLocating}
                                onClick={() => selectNearest(ADULT_SERIES)}
                                variant="primary">
                                {isLocating ? "Finding your location..." : "Remind me at my 10 nearest parkruns"}
                            </Button>
                            <div className="nearest-alternatives">
                                <Button disabled={!remoteLocations || isLocating} onClick={() => selectNearest(JUNIOR_SERIES)} variant="link">Use my 10 nearest junior parkruns</Button>
                                <Button disabled={!remoteLocations || isLocating} onClick={sortByNearest} variant="link">Sort the list by nearest</Button>
                            </div>
                            {locationError && <div role="alert" className="location-error">{locationError}</div>}
                        </Col>
                    </Row>
                )}
                <Row style={{ marginBottom: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        <div style={{ display: "flex", flexDirection: "row", gap: "10px", width: "100%", alignItems: "stretch" }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <Select
                                    isMulti
                                    options={locations.map(pr => ({ value: pr.properties.eventname, label: pr.properties.EventShortName }))}
                                    value={selectedLocations.map(sel => ({ value: sel.properties.eventname, label: sel.properties.EventShortName }))}
                                    onChange={opts => {
                                        const eventnames = (opts || []).map(opt => opt.value).slice(0, MAX_LOCATIONS);
                                        setSelectedLocations(eventnames.map(eventname => locations.find(loc => loc.properties.eventname === eventname)));
                                    }}
                                    closeMenuOnSelect={false}
                                    isOptionDisabled={() => selectedLocations.length >= MAX_LOCATIONS}
                                    placeholder="Or choose up to 10 parkruns..."
                                    aria-label="Select parkruns"
                                    maxMenuHeight={300}
                                    styles={{
                                        ...selectStyles,
                                        container: (provided) => ({ ...provided, width: "100%" }),
                                        loadingMessage: (provided) => ({ ...provided, color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222' })
                                    }}
                                    isLoading={isLoadingLocations}
                                />
                            </div>
                        </div>
                    </Col>
                </Row>
                <Row style={{ marginBottom: "10px" }}>
                    <Col sm={{ span: 12 }}>
                        <Button
                            disabled={isLoadingLocations || !parkRunId}
                            variant="success"
                            onClick={goToPass}>Generate Pass</Button>
                    </Col>
                </Row>
            </Container >

        </div >
    );
}
