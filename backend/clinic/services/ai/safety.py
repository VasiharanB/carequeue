"""Checks on words before they leave the server, and on words that come back."""

import re

TAMIL = re.compile(r"[\u0b80-\u0bff]")
LINK = re.compile(r"https?:|www\.|\.com|\.in\b|[<>{}\[\]`]|@", re.I)

MEDICAL = re.compile(
    r"\b(pain|ache|aching|hurt\w*|fever|symptom\w*|sick|ill|illness|disease|diagnos\w*|treat\w*|medicine\w*|medical|"
    r"medication|tablet\w*|pill\w*|dose|drug\w*|prescri\w*|bleed\w*|blood pressure|chest|breath\w*|dizz\w*|faint\w*|"
    r"vomit\w*|nausea|cough\w*|infection|allerg\w*|pregnan\w*|cancer|diabet\w*|surgery|injur\w*|swell\w*|rash|"
    r"unwell|worse|emergency|urgent\w*|priority|ambulance|dying|die|suicid\w*)\b"
    r"|வலி|காய்ச்ச|மருந்து|மாத்திரை|நோய்|இரத்தப்போக்கு|ரத்தம்|மூச்சு|மயக்க|தலைசுற்ற|வாந்தி|இருமல்|அவசர|"
    r"சிகிச்சை|அறிகுறி|கர்ப்ப|புற்று|உடல்நிலை|உடம்பு|நெஞ்சு|வீக்க",
    re.I,
)

# Words that would add a cause, a promise, a ranking or advice.
CLAIMS = re.compile(
    r"\b(because|due to|since|caused?|reason|guarantee\w*|promise\w*|definitely|certainly|exactly|soon|shortly|"
    r"best|recommend\w*|should|must|first in|priority|dr|doctor [a-z]|token)\b"
    r"|காரண|ஏனெனில்|ஏனென்றால்|உறுதி|விரைவில்|சிறந்த|பரிந்துரை|டோக்கன்|கட்டாய",
    re.I,
)


def has_medical(text):
    return bool(MEDICAL.search(text))


def plain(text, language, limit):
    """Short, one language, no numbers, links, names of causes, promises or medical words."""
    letters = [c for c in text if c.isalpha() or TAMIL.match(c)]
    tamil = sum(1 for c in letters if TAMIL.match(c))
    right_script = tamil * 10 >= len(letters) * 6 if language == "ta" else tamil == 0
    return bool(
        letters
        and len(text) <= limit
        and right_script
        and "\n" not in text
        and not any(c.isdigit() for c in text)
        and not LINK.search(text)
        and not has_medical(text)
        and not CLAIMS.search(text)
    )
