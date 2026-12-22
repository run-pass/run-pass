import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Button, Container, Form, FormControl, InputGroup, Modal } from "react-bootstrap";
import Select from "react-select";
import { ADULT_SERIES, JUNIOR_SERIES, MAX_LOCATIONS, sortByDistanceFromMe } from "./parkruns";
import "./darkmode.css";
import { API_BASE } from "../apiBase";
import addToAppleWalletBadge from "../assets/Add_to_Apple_Wallet_rgb_US-UK.png";
import addToGoogleWallet from "../assets/add_to_google_wallet_en_GB.svg";
import addToGoogleWalletBadge from "../assets/add_to_google_wallet_badge_en_GB.svg";

const SITE_URL = "https://getrunpass.com";

type ParkrunChoice = "nearest" | "nearest-junior" | "manual";

type WalletPlatform = "android" | "ios" | "desktop";
type WalletEndpoint = "passbook" | "google-wallet";

function getWalletPlatform(): WalletPlatform {
    const userAgent = navigator.userAgent || "";

    if (/android/i.test(userAgent)) {
        return "android";
    }

    // iPadOS Safari reports itself as a Mac by default; no real Mac has a
    // multi-touch screen, so touch points tell the two apart.
    const isIPadOS = /Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;

    if (/iPad|iPhone|iPod/i.test(userAgent) || isIPadOS) {
        return "ios";
    }

    return "desktop";
}

const PLATFORM_COPY: Record<WalletPlatform, { device: string; locationsHeading: string; locationsHelp: string }> = {
    ios: {
        device: "your iPhone",
        locationsHeading: "Show pass on home screen",
        locationsHelp: "Your pass can appear by itself when you arrive, so you don't have to look for it.",
    },
    android: {
        device: "your Android phone",
        locationsHeading: "Remind me about my pass",
        locationsHelp: "Google Wallet can remind you about your pass when you arrive, so you don't have to look for it.",
    },
    desktop: {
        device: "your iPhone or Android phone",
        locationsHeading: "Show pass on home screen",
        locationsHelp: "Your phone can bring up your pass when you arrive, so you don't have to look for it.",
    },
};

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
    const [isPassRequested, setIsPassRequested] = useState(false);
    const [isLinkCopied, setIsLinkCopied] = useState(false);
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
        const update = () => {
            const denied = status.state === "denied";
            setLocationUnavailable(denied);
            if (denied) {
                setParkrunChoice(current => current ?? "manual");
            }
        };

        navigator.geolocation && navigator.permissions?.query({ name: "geolocation" }).then(result => {
            status = result;
            status.addEventListener("change", update);
            update();
        }).catch(() => { /* Not supported: we find out when they ask for it. */ });

        return () => status?.removeEventListener("change", update);
    }, []);

    // Use remoteLocations only; do not fallback to local asset
    const locations = locationsWithProximity || (remoteLocations ? remoteLocations.sort((a, b) => (a.properties.EventShortName > b.properties.EventShortName ? 1 : -1)) : []);

    // Resolves to undefined, and leaves just the list, if we can't locate them.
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
            // The list is all that works without location.
            latestChoice.current = "manual";
            setParkrunChoice("manual");
        }
    }

    const goToWallet = (endpoint: WalletEndpoint) => {
        // The pass opens over the page, or they come back from it, so this is what they see next.
        setIsPassRequested(true);
        setIsLinkCopied(false);
        // Encoded, so that a name can include characters like &.
        const params = new URLSearchParams({ barcode: `A${parkRunId}` });
        if (name.trim()) {
            params.set("name", name.trim());
        }
        selectedLocations.forEach(location => params.append("locations", location.properties.eventname));
        window.location.href = `${API_BASE}/${endpoint}?${params}`;
    }

    const walletPlatform = getWalletPlatform();
    const copy = PLATFORM_COPY[walletPlatform];

    // Opens the phone's share menu, or copies the link in browsers without one.
    const shareSite = async () => {
        try {
            if (navigator.share) {
                await navigator.share({ title: "getrunpass.com", url: SITE_URL });
            } else {
                await navigator.clipboard.writeText(SITE_URL);
                setIsLinkCopied(true);
            }
        } catch (e) {
            // Closing the share menu without picking anything also lands here.
            if (e.name !== "AbortError") {
                console.error("Error sharing:", e);
            }
        }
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
                <header>
                    <h1 className="h2">🏃 getrunpass.com</h1>
                    <p>
                        This app allows you to create a pass for {copy.device} that has your parkrun barcode on it. parkrun now <a target="_blank" href="https://blog.parkrun.com/uk/2021/11/22/scanning-from-mobile-devices/">accepts digital barcodes</a>.
                    </p>
                </header>
                <section>
                    <label className="section-heading" htmlFor="parkrun-id">Your parkrun ID <span className="step-label step-label-required">Required</span></label>
                    <p className="section-help" id="parkrun-id-help">
                        The number after the letter "A" below your barcode. Can't find it? parkrun has <a target="_blank" href="https://support.parkrun.com/hc/en-us/articles/205632182-2-1-How-do-I-access-my-parkrun-profile">instructions</a>.
                    </p>
                    <InputGroup>
                        <InputGroup.Text>A-</InputGroup.Text>
                        <FormControl
                            id="parkrun-id"
                            value={parkRunId}
                            onChange={(e) => setParkRunId(e.target.value.replace(/\D/g, ''))}
                            placeholder="parkrun ID (omit the A)"
                            maxLength={10}
                            aria-describedby="parkrun-id-help"
                            inputMode="numeric"
                            required
                        />
                    </InputGroup>
                </section>
                <section>
                    <label className="section-heading" htmlFor="name">Name on pass <span className="step-label">Optional</span></label>
                    <p className="section-help" id="name-help">Useful if you keep more than one pass on your phone.</p>
                    <FormControl
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Name"
                        maxLength={50}
                        aria-describedby="name-help"
                    />
                </section>
                <section>
                    <fieldset>
                        <legend className="section-heading">{copy.locationsHeading} <span className="step-label">Optional</span></legend>
                        {!locationUnavailable && (
                            <>
                                <p className="section-help">{copy.locationsHelp}</p>
                                <Form.Check type="radio" name="parkrun-choice" id="nearest" label="at my 10 nearest parkruns"
                                    disabled={!remoteLocations} checked={parkrunChoice === "nearest"} onChange={() => chooseParkruns("nearest")} />
                                <Form.Check type="radio" name="parkrun-choice" id="nearest-junior" label="at my 10 nearest junior parkruns"
                                    disabled={!remoteLocations} checked={parkrunChoice === "nearest-junior"} onChange={() => chooseParkruns("nearest-junior")} />
                                <Form.Check type="radio" name="parkrun-choice" id="manual" label="at parkruns I choose"
                                    disabled={!remoteLocations} checked={parkrunChoice === "manual"} onChange={() => chooseParkruns("manual")} />
                            </>
                        )}
                        {locationUnavailable && !isLocating && (
                            <div role="status">
                                Choose the parkruns where your pass should appear.
                                {navigator.geolocation && <>{" "}To find your nearest ones instead, allow location access for this site, then refresh the page.</>}
                            </div>
                        )}
                    </fieldset>
                    {isLocating && <div role="status">Finding your location...</div>}
                    {(parkrunChoice || locationUnavailable) && !isLocating && (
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
                </section>
                <div className="submit-row">
                    <div className="wallet-buttons">
                        {walletPlatform === "ios" && (
                            <Button
                                disabled={!parkRunId}
                                variant="success"
                                onClick={() => goToWallet("passbook")}>Generate Pass</Button>
                        )}
                        {walletPlatform === "desktop" && (
                            <button
                                type="button"
                                className="wallet-button apple-wallet-badge"
                                disabled={!parkRunId}
                                onClick={() => goToWallet("passbook")}>
                                <img src={addToAppleWalletBadge} alt="Add to Apple Wallet" />
                            </button>
                        )}
                        {walletPlatform !== "ios" && (
                            <button
                                type="button"
                                className="wallet-button"
                                disabled={!parkRunId}
                                onClick={() => goToWallet("google-wallet")}>
                                <img src={walletPlatform === "desktop" ? addToGoogleWalletBadge : addToGoogleWallet} alt="Add to Google Wallet" />
                            </button>
                        )}
                    </div>
                </div>
                <footer>
                    Issues or feedback? <a target="_blank" href="https://github.com/run-pass/run-pass/issues/new">Create an issue on GitHub</a> or <a target="_blank" href="mailto:billy.trend@gmail.com">send me an email</a>.
                </footer>
            </Container >
            <Modal fullscreen show={isPassRequested} onHide={() => setIsPassRequested(false)} aria-labelledby="after-pass-title">
                <Modal.Body className="after-pass">
                    <h2 id="after-pass-title">Thanks, enjoy your runpass!</h2>
                    <p>If you have any suggestions, <a target="_blank" href="mailto:billy.trend@gmail.com">let me know</a>.</p>
                    <p>Please also check out my other project, <a target="_blank" rel="noopener" href="https://dailycryptic.com">Daily Cryptic</a>, a small daily crossword.</p>
                    <div className="after-pass-actions">
                        <Button variant="outline-secondary" onClick={() => setIsPassRequested(false)}>Go back</Button>
                        <Button variant="outline-secondary" onClick={shareSite}>Share getrunpass.com</Button>
                        {isLinkCopied && <span role="status">Link copied</span>}
                    </div>
                </Modal.Body>
            </Modal>

        </div >
    );
}
