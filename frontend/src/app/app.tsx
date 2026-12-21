import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Button, Col, Container, Form, FormControl, InputGroup, Row } from "react-bootstrap";
import Select from "react-select";
import { ADULT_SERIES, JUNIOR_SERIES, MAX_LOCATIONS, sortByDistanceFromMe } from "./parkruns";
import "./darkmode.css";
import { API_BASE } from "../apiBase";

type ParkrunChoice = "nearest" | "nearest-junior" | "manual";

export function App() {
    const [parkRunId, setParkRunId] = useState("");
    const [name, setName] = useState("");
    const [locationsWithProximity, setLocationsWithProximity] = useState(undefined);
    const [selectedLocations, setSelectedLocations] = useState([]);
    const [isLoadingLocations, setIsLoadingLocations] = useState(false);
    const [remoteLocations, setRemoteLocations] = useState(undefined);
    const [parkrunChoice, setParkrunChoice] = useState<ParkrunChoice>(undefined);
    const latestChoice = useRef<ParkrunChoice>(undefined);
    const [isLocating, setIsLocating] = useState(false);
    const [locationUnavailable, setLocationUnavailable] = useState(!navigator.geolocation);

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

    // Spot a visitor who has already blocked location. This never prompts.
    useEffect(() => {
        let status: PermissionStatus;
        const update = () => setLocationUnavailable(status.state === "denied");

        navigator.geolocation && navigator.permissions?.query({ name: "geolocation" }).then(result => {
            status = result;
            status.addEventListener("change", update);
            update();
        }).catch(() => { /* Not supported: we find out when they ask for it. */ });

        return () => status?.removeEventListener("change", update);
    }, []);

    // Use remoteLocations only; do not fallback to local asset
    const locations = locationsWithProximity || (remoteLocations ? remoteLocations.sort((a, b) => (a.properties.EventShortName > b.properties.EventShortName ? 1 : -1)) : []);

    // Resolves to undefined, and collapses the options to a message, if we can't locate them.
    const sortByNearest = async () => {
        if (locationsWithProximity) {
            return locationsWithProximity;
        }

        setIsLocating(true);
        try {
            const nearest = await sortByDistanceFromMe(remoteLocations);
            setLocationsWithProximity(nearest);
            setLocationUnavailable(false);
            return nearest;
        } catch (e) {
            console.error("Error getting location:", e);
            setLocationUnavailable(true);
            return undefined;
        } finally {
            setIsLocating(false);
        }
    }

    const chooseParkruns = async (choice: ParkrunChoice) => {
        latestChoice.current = choice;
        setParkrunChoice(choice);

        if (choice === "manual") {
            return;
        }

        const nearest = await sortByNearest();

        // They may have picked another option while we were finding them.
        if (latestChoice.current !== choice) {
            return;
        }

        if (nearest) {
            const series = choice === "nearest" ? ADULT_SERIES : JUNIOR_SERIES;
            setSelectedLocations(nearest.filter(loc => loc.properties.seriesid === series).slice(0, MAX_LOCATIONS));
        } else {
            // Keep the list on show if it already holds parkruns, as they will be on the pass.
            const fallback = selectedLocations.length > 0 ? "manual" : undefined;
            latestChoice.current = fallback;
            setParkrunChoice(fallback);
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
                        <fieldset>
                            <legend className="section-heading">Show pass on home screen <span>(optional)</span></legend>
                            {!locationUnavailable && (
                                <>
                                    <p className="section-help">Your pass can appear by itself when you arrive, so you don't have to look for it.</p>
                                    <Form.Check type="radio" name="parkrun-choice" id="nearest" label="at my 10 nearest parkruns"
                                        disabled={!remoteLocations} checked={parkrunChoice === "nearest"} onChange={() => chooseParkruns("nearest")} />
                                    <Form.Check type="radio" name="parkrun-choice" id="nearest-junior" label="at my 10 nearest junior parkruns"
                                        disabled={!remoteLocations} checked={parkrunChoice === "nearest-junior"} onChange={() => chooseParkruns("nearest-junior")} />
                                    <Form.Check type="radio" name="parkrun-choice" id="manual" label="at parkruns I choose"
                                        disabled={!remoteLocations} checked={parkrunChoice === "manual"} onChange={() => chooseParkruns("manual")} />
                                </>
                            )}
                            {locationUnavailable && !isLocating && (
                                <div role="alert">
                                    We can't find your nearest parkruns without your location.
                                    {navigator.geolocation && <>{" "}Allow location access for this site, then <Button className="inline-link" disabled={!remoteLocations} onClick={() => chooseParkruns("nearest")} variant="link">try again</Button>.</>}
                                    {parkrunChoice !== "manual" && <>{" "}You can also <Button className="inline-link" disabled={!remoteLocations} onClick={() => chooseParkruns("manual")} variant="link">choose parkruns yourself</Button>.</>}
                                </div>
                            )}
                        </fieldset>
                        {isLocating && <div role="status">Finding your location...</div>}
                        {parkrunChoice && !isLocating && (
                            <div className="chosen-parkruns">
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
                            placeholder="Choose up to 10 parkruns..."
                            aria-label="Select parkruns"
                            maxMenuHeight={300}
                            styles={{
                                ...selectStyles,
                                container: (provided) => ({ ...provided, width: "100%" }),
                                loadingMessage: (provided) => ({ ...provided, color: window.matchMedia('(prefers-color-scheme: dark)').matches ? '#d0d0d0' : '#222' })
                            }}
                            isLoading={isLoadingLocations}
                        />
                                {parkrunChoice === "manual" && !locationUnavailable && !locationsWithProximity && (
                                    <Button onClick={sortByNearest} variant="link">Sort the list by nearest</Button>
                                )}
                            </div>
                        )}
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
