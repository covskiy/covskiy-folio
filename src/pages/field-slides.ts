import "./styles";
import "../css/pages/field-slides.css";
import worksJson from "../../scripts/works-data.json?raw";

const prompt = document.querySelector<HTMLTextAreaElement>("[data-cover-prompt]")!;
prompt.value = JSON.parse(worksJson)["meter-reading"].figureNotes[0];
