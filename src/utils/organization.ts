interface SourceSubType {
    sourceType: {
        id: string;
        name: string;
        levelDisplay?: string | null;
    };
}

export function sourceSubTypeGroupKeySelector(subType: SourceSubType) {
    return subType.sourceType.id;
}

export function sourceSubTypeGroupLabelSelector({ sourceType }: SourceSubType) {
    return sourceType.levelDisplay
        ? `${sourceType.name} (${sourceType.levelDisplay})`
        : sourceType.name;
}

interface Organization {
    name: string;
    countries: { idmcShortName: string }[];
    sourceSubType?: {
        sourceType: {
            levelDisplay?: string | null;
        };
    } | null;
}

export function organizationLabelSelector(organization: Organization) {
    const countries = organization.countries
        .map((country) => country.idmcShortName)
        .join(', ');

    const label = countries
        ? `${organization.name} - ${countries}`
        : organization.name;

    const level = organization.sourceSubType?.sourceType.levelDisplay;

    return level
        ? `${label} (${level})`
        : label;
}
