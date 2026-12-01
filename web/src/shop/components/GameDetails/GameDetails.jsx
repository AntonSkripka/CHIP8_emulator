import { useState } from 'react';
import { createPortal } from 'react-dom';
import { authorLine, releaseDate } from '../../utils/catalog.js';
import {
    DetailsActions,
    DetailsBackdrop,
    DetailsCloseButton,
    DetailsHeader,
    DetailsImagePlaceholder,
    DetailsMeta,
    DetailsMetaItem,
    DetailsMetaLabel,
    DetailsMetaValue,
    DetailsPanel,
    DetailsSection,
    DetailsSectionBody,
    DetailsSectionTitle,
    DetailsTitle,
    DetailsKicker,
    StoreError,
    StorePrimaryButton,
    StoreButton,
    MediaCarousel,
    MediaFrame,
    MediaImage,
    MediaNavButton,
    MediaControls,
    MediaCounter,
    MediaIndicators,
    MediaIndicator
} from './GameDetails.styled.jsx';

const DISPLAYED_FIELDS = new Set(['title', 'authors', 'images', 'desc', 'howto', 'release', 'options']);

export function GameDetails({
    game,
    authors,
    imageUrls = [],
    busy,
    error,
    isClosing,
    onClose,
    onAnimationEnd,
    onSave,
    onLoad
}) {
    const [activeMediaIndex, setActiveMediaIndex] = useState(0);
    const additionalDetails = Object.entries(game).filter(([key]) => !DISPLAYED_FIELDS.has(key));
    const supportsEmulator = !game.platform || game.platform.toLowerCase() === 'chip8';
    const activeMediaUrl = imageUrls[activeMediaIndex];

    function showMedia(index) {
        setActiveMediaIndex((index + imageUrls.length) % imageUrls.length);
    }

    return createPortal(
        <DetailsBackdrop
            $isClosing={isClosing}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            onAnimationEnd={onAnimationEnd}
        >
            <DetailsPanel role="dialog" aria-modal="true" aria-labelledby="game-details-title">
                <DetailsHeader>
                    <div>
                        <DetailsKicker>GAME DETAILS</DetailsKicker>
                        <DetailsTitle id="game-details-title">{game.title}</DetailsTitle>
                    </div>
                    <DetailsCloseButton type="button" onClick={onClose}>
                        [ ESC ] CLOSE
                    </DetailsCloseButton>
                </DetailsHeader>
                <MediaCarousel aria-label={`${game.title} screenshots`}>
                    <MediaFrame>
                        {activeMediaUrl
                            ? <MediaImage
                                key={activeMediaUrl}
                                src={activeMediaUrl}
                                alt={`${game.title} preview ${activeMediaIndex + 1}`}
                            />
                            : <DetailsImagePlaceholder>NO PREVIEW AVAILABLE</DetailsImagePlaceholder>}
                        {imageUrls.length > 1 && <>
                            <MediaNavButton
                                type="button"
                                $side="left"
                                aria-label="Previous preview"
                                onClick={() => showMedia(activeMediaIndex - 1)}
                            >
                                &lt;
                            </MediaNavButton>
                            <MediaNavButton
                                type="button"
                                $side="right"
                                aria-label="Next preview"
                                onClick={() => showMedia(activeMediaIndex + 1)}
                            >
                                &gt;
                            </MediaNavButton>
                        </>}
                    </MediaFrame>
                    {imageUrls.length > 1 && (
                        <MediaControls>
                            <MediaCounter aria-live="polite">
                                FRAME {String(activeMediaIndex + 1).padStart(2, '0')} / {String(imageUrls.length).padStart(2, '0')}
                            </MediaCounter>
                            <MediaIndicators role="group" aria-label="Choose preview">
                                {imageUrls.map((url, index) => (
                                    <MediaIndicator
                                        key={`${url}-${index}`}
                                        type="button"
                                        $active={index === activeMediaIndex}
                                        aria-label={`Show preview ${index + 1}`}
                                        aria-pressed={index === activeMediaIndex}
                                        onClick={() => showMedia(index)}
                                    />
                                ))}
                            </MediaIndicators>
                        </MediaControls>
                    )}
                </MediaCarousel>
                <DetailsMeta>
                    <DetailsMetaItem><DetailsMetaLabel>AUTHOR</DetailsMetaLabel><DetailsMetaValue>{authorLine(authors, game.authors)}</DetailsMetaValue></DetailsMetaItem>
                    <DetailsMetaItem><DetailsMetaLabel>RELEASE</DetailsMetaLabel><DetailsMetaValue>{releaseDate(game.release)}</DetailsMetaValue></DetailsMetaItem>
                    {additionalDetails.map(([key, value]) => (
                        <DetailsMetaItem key={key}>
                            <DetailsMetaLabel>{key === 'event' ? 'EVENT' : key.toUpperCase()}</DetailsMetaLabel>
                            <DetailsMetaValue>{formatValue(value)}</DetailsMetaValue>
                        </DetailsMetaItem>
                    ))}
                </DetailsMeta>
                {game.desc && <DetailsSection>
                    <DetailsSectionTitle>DESCRIPTION</DetailsSectionTitle>
                    <DetailsSectionBody>{game.desc}</DetailsSectionBody>
                </DetailsSection>}
                {game.howto && <DetailsSection>
                    <DetailsSectionTitle>INSTRUCTIONS</DetailsSectionTitle>
                    <DetailsSectionBody>{game.howto}</DetailsSectionBody>
                </DetailsSection>}
                {error && <StoreError role="alert">{error}</StoreError>}
                <DetailsActions>
                    <StorePrimaryButton
                        type="button"
                        onClick={onLoad}
                        disabled={busy || !supportsEmulator}
                        title={supportsEmulator ? undefined : 'This emulator currently supports CHIP-8 only.'}
                    >
                        RUN IN EMULATOR
                    </StorePrimaryButton>
                    <StoreButton
                        type="button"
                        onClick={onSave}
                        disabled={busy || !supportsEmulator}
                        title={supportsEmulator ? undefined : 'Only CHIP-8 games can be added to the virtual disk.'}
                    >
                        ADD TO VIRTUAL DISK
                    </StoreButton>
                </DetailsActions>
            </DetailsPanel>
        </DetailsBackdrop>,
        document.body
    );
}

function formatValue(value) {
    if (value === null || value === undefined || value === '') return 'UNKNOWN';
    if (typeof value === 'object') {
        return Object.entries(value)
            .map(([key, item]) => `${key}: ${formatValue(item)}`)
            .join(' · ');
    }
    return String(value);
}
