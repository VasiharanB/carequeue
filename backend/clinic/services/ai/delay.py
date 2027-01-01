"""Drafts one English and Tamil delay notice for staff to read.

Gemini writes only a short opening and a next step. The doctor, the minutes and
the reason are inserted here, the same in both languages.
"""

import re

from pydantic import BaseModel, ConfigDict

from . import provider, safety

EN, TA = 300, 400  # The same limits as the notice itself.

REASONS = {
    "called_away": (" because of an urgent call", "அவசர அழைப்பு காரணமாக "),
    "arriving_late": (" and will arrive late", "வருகை தாமதமானதால் "),
    "longer_visits": (" because earlier visits took longer", "முந்தைய நோயாளிகளுக்குக் கூடுதல் நேரம் தேவைப்பட்டதால் "),
    "none": ("", ""),
}
STANDARD = {
    "opening_en": "",
    "opening_ta": "",
    "next_en": "Your place is safe. Open CareQueue to see your options, or ask the front desk.",
    "next_ta": "உங்கள் இடம் பாதுகாப்பாக உள்ளது. உங்கள் விருப்பங்களை CareQueue-இல் பாருங்கள் அல்லது வரவேற்பில் கேளுங்கள்.",
}


class Wording(BaseModel):
    model_config = ConfigDict(extra="forbid")
    opening_en: str
    opening_ta: str
    next_en: str
    next_ta: str


TASK = provider.Task(
    "delay",
    "Draft short, calm English and Tamil wording for an administrative delay notice in a fictional clinic. The app "
    "inserts all times, the doctor and the approved reason between your two sentences. Write opening_en and opening_ta: "
    "one short courteous sentence each, at most 80 characters, with the same meaning. Write next_en and next_ta: one "
    "short sentence each, at most 110 characters, inviting readers to review their options in CareQueue or ask "
    "reception, with the same meaning. Use the requested tone. Provide no names, numbers, times, diagnoses, causes, "
    "guarantees or promises about when anyone will be seen. Write natural spoken Tamil in Tamil script. "
    "Return only the requested fields.",
    Wording,
    1024,
    typed=False,
)


def compose(doctor, minutes, reason, words):
    en, ta = REASONS[reason]
    return {
        "message_en": f"{words['opening_en']} {doctor.name} is running about {minutes} minutes late{en}. "
                      f"{words['next_en']}".strip(),
        "message_ta": f"{words['opening_ta']} {doctor.name_ta or doctor.name} {ta}சுமார் {minutes} நிமிடம் தாமதமாகப் "
                      f"பார்ப்பார். {words['next_ta']}".strip(),
    }


def sentence(text):
    text = " ".join(text.split())
    return text if text.endswith((".", "!", "?")) else text + "."


def safe(words):
    return (
        safety.plain(words["opening_en"], "en", 120)
        and safety.plain(words["opening_ta"], "ta", 150)
        and safety.plain(words["next_en"], "en", 150)
        and safety.plain(words["next_ta"], "ta", 190)
        # Both languages must offer a next step.
        and re.search(r"option|choice|reception|front desk", words["next_en"], re.I)
        and re.search(r"விருப்ப|தேர்வு|வரவேற்பு|வரவேற்பி", words["next_ta"])
    )


def draft(doctor, minutes, reason, tone):
    def answer(words, **meta):
        data = {"minutes": minutes, "reason": reason, **compose(doctor, minutes, reason, words)}
        return provider.reply("en", data, **meta)

    sent = {"tone": tone}
    try:
        reply = provider.ask(TASK, sent)
    except provider.Unavailable as error:
        return answer(STANDARD, reason=error.reason)
    words = {key: sentence(value) for key, value in reply.model_dump().items()}
    result = compose(doctor, minutes, reason, words)
    if not safe(words) or len(result["message_en"]) > EN or len(result["message_ta"]) > TA:
        return answer(STANDARD, reason=provider.refused(TASK))
    return answer(words, source="gemini", sent=sent)
