const canvas = document.getElementById('staff');
const ctx = canvas.getContext('2d');

const NOTE_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NOTE_VALUES = { whole: 4, half: 2, quarter: 1, eighth: 0.5 };

const KEY_SIGNATURES = {
    'C': { sharps: [], flats: [] },
    'G': { sharps: ['F'], flats: [] },
    'D': { sharps: ['F', 'C'], flats: [] },
    'A': { sharps: ['F', 'C', 'G'], flats: [] },
    'F': { sharps: [], flats: ['B'] },
    'Bb': { sharps: [], flats: ['B', 'E'] }
};

const STAFF_CONFIG = {
    top: 80,
    lineSpacing: 12,
    startX: 80,
    noteSpacing: 40,
    noteWidth: 28
};

const STAFF_POSITIONS = (function() {
    const positions = [];
    const lineSpacing = STAFF_CONFIG.lineSpacing;
    const staffTop = STAFF_CONFIG.top;

    positions.push({ y: staffTop - lineSpacing * 4, pitch: 'B5', type: 'ledger' });
    positions.push({ y: staffTop - lineSpacing * 3.5, pitch: 'A5', type: 'space' });
    positions.push({ y: staffTop - lineSpacing * 3, pitch: 'G5', type: 'ledger' });
    positions.push({ y: staffTop - lineSpacing * 2.5, pitch: 'F5', type: 'space' });
    positions.push({ y: staffTop - lineSpacing * 2, pitch: 'E5', type: 'ledger' });
    positions.push({ y: staffTop - lineSpacing * 1.5, pitch: 'D5', type: 'space' });
    positions.push({ y: staffTop - lineSpacing, pitch: 'C5', type: 'ledger' });
    positions.push({ y: staffTop - lineSpacing * 0.5, pitch: 'B4', type: 'space' });

    positions.push({ y: staffTop, pitch: 'F5', type: 'line', lineNum: 5 });
    positions.push({ y: staffTop + lineSpacing * 0.5, pitch: 'E5', type: 'space', spaceNum: 4 });
    positions.push({ y: staffTop + lineSpacing, pitch: 'D5', type: 'line', lineNum: 4 });
    positions.push({ y: staffTop + lineSpacing * 1.5, pitch: 'C5', type: 'space', spaceNum: 3 });
    positions.push({ y: staffTop + lineSpacing * 2, pitch: 'B4', type: 'line', lineNum: 3 });
    positions.push({ y: staffTop + lineSpacing * 2.5, pitch: 'A4', type: 'space', spaceNum: 2 });
    positions.push({ y: staffTop + lineSpacing * 3, pitch: 'G4', type: 'line', lineNum: 2 });
    positions.push({ y: staffTop + lineSpacing * 3.5, pitch: 'F4', type: 'space', spaceNum: 1 });
    positions.push({ y: staffTop + lineSpacing * 4, pitch: 'E4', type: 'line', lineNum: 1 });

    positions.push({ y: staffTop + lineSpacing * 4.5, pitch: 'D4', type: 'space' });
    positions.push({ y: staffTop + lineSpacing * 5, pitch: 'C4', type: 'ledger' });
    positions.push({ y: staffTop + lineSpacing * 5.5, pitch: 'B3', type: 'space' });
    positions.push({ y: staffTop + lineSpacing * 6, pitch: 'A3', type: 'ledger' });
    positions.push({ y: staffTop + lineSpacing * 6.5, pitch: 'G3', type: 'space' });
    positions.push({ y: staffTop + lineSpacing * 7, pitch: 'F3', type: 'ledger' });
    positions.push({ y: staffTop + lineSpacing * 7.5, pitch: 'E3', type: 'space' });
    positions.push({ y: staffTop + lineSpacing * 8, pitch: 'D3', type: 'ledger' });
    positions.push({ y: staffTop + lineSpacing * 8.5, pitch: 'C3', type: 'space' });
    positions.push({ y: staffTop + lineSpacing * 9, pitch: 'B2', type: 'ledger' });

    return positions.sort((a, b) => a.y - b.y);
})();

function getPitchName(pitch, octave) {
    return pitch + octave;
}

function parsePitchName(pitchName) {
    const match = pitchName.match(/^([A-G])(\d)$/);
    if (!match) return null;
    return { pitch: match[1], octave: parseInt(match[2]) };
}

function getHalfStepsFromPitchName(pitchName) {
    const parsed = parsePitchName(pitchName);
    if (!parsed) return 0;
    const staffBottom = STAFF_CONFIG.top + STAFF_CONFIG.lineSpacing * 4;
    const pos = STAFF_POSITIONS.find(p => p.pitch === pitchName);
    if (pos) {
        return Math.round((staffBottom - pos.y) / (STAFF_CONFIG.lineSpacing / 2));
    }
    const noteIndex = NOTE_NAMES.indexOf(parsed.pitch);
    const octaveDiff = parsed.octave - 4;
    return octaveDiff * 7 + noteIndex;
}

let state = {
    notes: [],
    selectedNoteIndex: -1,
    currentNoteType: 'whole',
    currentAccidental: 'none',
    keySignature: 'C',
    timeSignature: '4/4',
    bpm: 100,
    isPlaying: false,
    audioContext: null,
    schedulerTimer: null,
    nextNoteTime: 0,
    currentNoteIndex: 0
};

function getTimeSignatureInfo(sig) {
    const [beats, noteUnit] = sig.split('/').map(Number);
    return { beats, noteUnit, beatsPerMeasure: beats, unitValue: 4 / noteUnit };
}

function getMidiNumber(pitch, octave, accidental) {
    const noteOrder = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let midi = (octave + 1) * 12 + noteOrder[pitch];
    if (accidental === 'sharp') midi += 1;
    if (accidental === 'flat') midi -= 1;
    return midi;
}

function getFrequencyFromMidi(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

function getPitchFromY(y) {
    let closestPos = null;
    let minDist = Infinity;

    for (const pos of STAFF_POSITIONS) {
        const dist = Math.abs(y - pos.y);
        if (dist < minDist) {
            minDist = dist;
            closestPos = pos;
        }
    }

    if (!closestPos) {
        return { pitch: 'C', octave: 4, halfSteps: 0, pitchName: 'C4' };
    }

    const parsed = parsePitchName(closestPos.pitch);
    const staffBottom = STAFF_CONFIG.top + STAFF_CONFIG.lineSpacing * 4;
    const halfSteps = Math.round((staffBottom - closestPos.y) / (STAFF_CONFIG.lineSpacing / 2));

    return {
        pitch: parsed.pitch,
        octave: parsed.octave,
        halfSteps: halfSteps,
        pitchName: closestPos.pitch
    };
}

function getYFromPitch(halfSteps) {
    const staffBottom = STAFF_CONFIG.top + STAFF_CONFIG.lineSpacing * 4;
    return staffBottom - halfSteps * (STAFF_CONFIG.lineSpacing / 2);
}

function getYFromPitchName(pitchName) {
    const halfSteps = getHalfStepsFromPitchName(pitchName);
    return getYFromPitch(halfSteps);
}

function getAccidentalForNote(pitch, index) {
    const keySig = KEY_SIGNATURES[state.keySignature];
    if (state.currentAccidental !== 'none') {
        return state.currentAccidental;
    }
    if (keySig.sharps.includes(pitch)) return 'sharp';
    if (keySig.flats.includes(pitch)) return 'flat';
    for (let i = index - 1; i >= 0; i--) {
        const prevNote = state.notes[i];
        if (prevNote.pitch === pitch && prevNote.measure === state.notes[index]?.measure) {
            return prevNote.accidental || 'none';
        }
    }
    return 'none';
}

function calculateMeasure(beatIndex) {
    const { beatsPerMeasure } = getTimeSignatureInfo(state.timeSignature);
    return Math.floor(beatIndex / beatsPerMeasure);
}

function recalculateBeatPositions() {
    let currentBeat = 0;
    state.notes.forEach((note, index) => {
        note.beat = currentBeat;
        note.measure = calculateMeasure(currentBeat);
        note.halfSteps = getHalfStepsFromPitchName(note.pitchName);
        currentBeat += NOTE_VALUES[note.type];
    });
}

function getNoteX(beat) {
    const { beatsPerMeasure } = getTimeSignatureInfo(state.timeSignature);
    const measure = Math.floor(beat / beatsPerMeasure);
    const beatInMeasure = beat - measure * beatsPerMeasure;
    const measureWidth = beatsPerMeasure * STAFF_CONFIG.noteSpacing;
    return STAFF_CONFIG.startX + measure * (measureWidth + 30) + beatInMeasure * STAFF_CONFIG.noteSpacing + 20;
}

function drawStaff() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;

    for (let i = 0; i < 5; i++) {
        const y = STAFF_CONFIG.top + i * STAFF_CONFIG.lineSpacing;
        ctx.beginPath();
        ctx.moveTo(STAFF_CONFIG.startX - 20, y);
        ctx.lineTo(canvas.width - 40, y);
        ctx.stroke();
    }

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(STAFF_CONFIG.startX - 20, STAFF_CONFIG.top);
    ctx.lineTo(STAFF_CONFIG.startX - 20, STAFF_CONFIG.top + 4 * STAFF_CONFIG.lineSpacing);
    ctx.stroke();
    ctx.lineWidth = 1;

    drawKeySignature();
    drawTimeSignature();
    drawMeasureLines();
    drawNotes();
    drawLedgerLines();
}

function drawKeySignature() {
    const keySig = KEY_SIGNATURES[state.keySignature];
    let x = STAFF_CONFIG.startX + 5;

    keySig.sharps.forEach(pitch => {
        const y = getYFromPitchName(pitch + '4');
        drawSharpSymbol(x, y);
        x += 18;
    });

    keySig.flats.forEach(pitch => {
        const y = getYFromPitchName(pitch + '4');
        drawFlatSymbol(x, y);
        x += 18;
    });
}

function drawTimeSignature() {
    const [beats, unit] = state.timeSignature.split('/');
    const x = STAFF_CONFIG.startX + 40;
    const centerY = STAFF_CONFIG.top + 2 * STAFF_CONFIG.lineSpacing;

    ctx.font = 'bold 24px serif';
    ctx.fillStyle = '#333';
    ctx.textAlign = 'center';
    ctx.fillText(beats, x, centerY - 6);
    ctx.fillText(unit, x, centerY + 20);
}

function drawMeasureLines() {
    const { beatsPerMeasure } = getTimeSignatureInfo(state.timeSignature);
    let totalBeats = 0;
    state.notes.forEach(note => {
        totalBeats = Math.max(totalBeats, note.beat + NOTE_VALUES[note.type]);
    });
    totalBeats = Math.max(totalBeats, beatsPerMeasure * 4);

    const measureWidth = beatsPerMeasure * STAFF_CONFIG.noteSpacing + 30;
    for (let m = 1; m <= Math.ceil(totalBeats / beatsPerMeasure); m++) {
        const x = STAFF_CONFIG.startX + m * measureWidth - 10;
        if (x < canvas.width - 60) {
            ctx.beginPath();
            ctx.moveTo(x, STAFF_CONFIG.top);
            ctx.lineTo(x, STAFF_CONFIG.top + 4 * STAFF_CONFIG.lineSpacing);
            ctx.stroke();
        }
    }
}

function drawLedgerLines() {
    state.notes.forEach(note => {
        const halfSteps = note.halfSteps !== undefined ? note.halfSteps : getHalfStepsFromPitchName(note.pitchName);
        const y = getYFromPitch(halfSteps);
        const x = getNoteX(note.beat);

        if (halfSteps < 0) {
            for (let i = -1; i >= halfSteps; i -= 2) {
                const ly = getYFromPitch(i);
                ctx.beginPath();
                ctx.moveTo(x - 12, ly);
                ctx.lineTo(x + 12, ly);
                ctx.stroke();
            }
        }
        if (halfSteps > 8) {
            for (let i = 9; i <= halfSteps; i += 2) {
                const ly = getYFromPitch(i);
                ctx.beginPath();
                ctx.moveTo(x - 12, ly);
                ctx.lineTo(x + 12, ly);
                ctx.stroke();
            }
        }
    });
}

function drawNotes() {
    state.notes.forEach((note, index) => {
        const x = getNoteX(note.beat);
        const halfSteps = note.halfSteps !== undefined ? note.halfSteps : getHalfStepsFromPitchName(note.pitchName);
        const y = getYFromPitch(halfSteps);
        const isSelected = index === state.selectedNoteIndex;

        if (isSelected) {
            ctx.fillStyle = 'rgba(102, 126, 234, 0.3)';
            ctx.fillRect(x - 18, y - 20, 36, 40);
        }

        drawNote(x, y, note.type, note.accidental, isSelected);
    });
}

function drawNote(x, y, type, accidental, selected) {
    ctx.save();
    ctx.fillStyle = selected ? '#667eea' : '#333';
    ctx.strokeStyle = selected ? '#667eea' : '#333';
    ctx.lineWidth = 1.5;

    const noteWidth = STAFF_CONFIG.noteWidth;
    const noteHeight = STAFF_CONFIG.lineSpacing * 0.9;

    if (accidental === 'sharp') {
        drawSharpSymbol(x - 22, y);
    } else if (accidental === 'flat') {
        drawFlatSymbol(x - 22, y);
    }

    ctx.beginPath();
    ctx.ellipse(x, y, noteWidth / 2, noteHeight / 2, -0.25, 0, Math.PI * 2);
    if (type === 'whole') {
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.fill();
    }

    if (type !== 'whole') {
        const stemUp = y > STAFF_CONFIG.top + 2 * STAFF_CONFIG.lineSpacing;
        const stemY = stemUp ? y - noteHeight / 2 : y + noteHeight / 2;
        const stemEndY = stemUp ? stemY - 40 : stemY + 40;
        const stemX = stemUp ? x + noteWidth / 2 - 2 : x - noteWidth / 2 + 2;

        ctx.beginPath();
        ctx.moveTo(stemX, stemY);
        ctx.lineTo(stemX, stemEndY);
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (type === 'eighth') {
            ctx.beginPath();
            ctx.moveTo(stemX, stemEndY);
            ctx.quadraticCurveTo(stemX + 15, stemEndY + (stemUp ? 5 : -5), stemX + 8, stemEndY + (stemUp ? 15 : -15));
            ctx.lineWidth = 3;
            ctx.stroke();
        }
    }

    ctx.restore();
}

function drawSharpSymbol(x, y) {
    ctx.save();
    ctx.fillStyle = '#333';
    ctx.font = 'bold 16px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♯', x, y);
    ctx.restore();
}

function drawFlatSymbol(x, y) {
    ctx.save();
    ctx.fillStyle = '#333';
    ctx.font = 'bold 18px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♭', x, y);
    ctx.restore();
}

function addNote(beat, pitchInfo) {
    const newNote = {
        beat: beat,
        pitch: pitchInfo.pitch,
        octave: pitchInfo.octave,
        pitchName: pitchInfo.pitchName,
        halfSteps: pitchInfo.halfSteps,
        type: state.currentNoteType,
        accidental: state.currentAccidental,
        measure: 0
    };

    let insertIndex = state.notes.findIndex(n => n.beat > beat);
    if (insertIndex === -1) insertIndex = state.notes.length;
    state.notes.splice(insertIndex, 0, newNote);

    state.notes.forEach((note, i) => {
        note.accidental = getAccidentalForNote(note.pitch, i);
    });

    recalculateBeatPositions();
    drawStaff();
}

function deleteSelectedNote() {
    if (state.selectedNoteIndex >= 0 && state.selectedNoteIndex < state.notes.length) {
        state.notes.splice(state.selectedNoteIndex, 1);
        state.selectedNoteIndex = -1;
        recalculateBeatPositions();
        drawStaff();
    }
}

function findNoteAtPosition(x, y) {
    for (let i = state.notes.length - 1; i >= 0; i--) {
        const note = state.notes[i];
        const noteX = getNoteX(note.beat);
        const halfSteps = note.halfSteps !== undefined ? note.halfSteps : getHalfStepsFromPitchName(note.pitchName);
        const noteY = getYFromPitch(halfSteps);

        if (Math.abs(x - noteX) < 20 && Math.abs(y - noteY) < 15) {
            return i;
        }
    }
    return -1;
}

function getBeatFromX(x) {
    const { beatsPerMeasure } = getTimeSignatureInfo(state.timeSignature);
    const measureWidth = beatsPerMeasure * STAFF_CONFIG.noteSpacing + 30;
    const adjustedX = x - STAFF_CONFIG.startX - 20;

    if (adjustedX < 0) return 0;

    const measure = Math.floor(adjustedX / measureWidth);
    const xInMeasure = adjustedX - measure * measureWidth;
    const beatInMeasure = Math.round(xInMeasure / STAFF_CONFIG.noteSpacing);

    return measure * beatsPerMeasure + Math.max(0, Math.min(beatsPerMeasure - 1, beatInMeasure));
}

function initAudio() {
    if (!state.audioContext) {
        state.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    return state.audioContext;
}

function playNote(frequency, startTime, duration) {
    const audioCtx = state.audioContext;

    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, startTime);

    gainNode.gain.setValueAtTime(0, startTime);
    gainNode.gain.linearRampToValueAtTime(0.3, startTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 0.9);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
}

function scheduleNote(note, time) {
    const parsed = parsePitchName(note.pitchName);
    const midi = getMidiNumber(parsed.pitch, parsed.octave, note.accidental);
    const freq = getFrequencyFromMidi(midi);
    const secondsPerBeat = 60 / state.bpm;
    const duration = NOTE_VALUES[note.type] * secondsPerBeat * 0.9;

    playNote(freq, time, duration);

    const noteIndex = state.notes.indexOf(note);
    const delayUntilNote = (time - state.audioContext.currentTime) * 1000;

    setTimeout(() => {
        if (state.isPlaying) {
            state.selectedNoteIndex = noteIndex;
            drawStaff();
        }
    }, Math.max(0, delayUntilNote));
}

function scheduler() {
    const scheduleAheadTime = 0.1;
    const secondsPerBeat = 60 / state.bpm;

    while (
        state.currentNoteIndex < state.notes.length &&
        state.nextNoteTime < state.audioContext.currentTime + scheduleAheadTime
    ) {
        const note = state.notes[state.currentNoteIndex];
        scheduleNote(note, state.nextNoteTime);

        state.nextNoteTime += NOTE_VALUES[note.type] * secondsPerBeat;
        state.currentNoteIndex++;
    }

    if (state.currentNoteIndex < state.notes.length) {
        state.schedulerTimer = setTimeout(scheduler, 25);
    } else {
        const lastNote = state.notes[state.notes.length - 1];
        const finalDuration = NOTE_VALUES[lastNote.type] * secondsPerBeat;
        const totalTime = (state.nextNoteTime - state.audioContext.currentTime) + finalDuration;

        setTimeout(() => {
            stopPlayback();
        }, totalTime * 1000 + 200);
    }
}

async function playScore() {
    if (state.isPlaying || state.notes.length === 0) return;

    state.isPlaying = true;
    const audioCtx = initAudio();
    await audioCtx.resume();

    state.currentNoteIndex = 0;
    state.nextNoteTime = audioCtx.currentTime + 0.1;

    scheduler();
}

function stopPlayback() {
    state.isPlaying = false;
    if (state.schedulerTimer) {
        clearTimeout(state.schedulerTimer);
        state.schedulerTimer = null;
    }
    if (state.audioContext) {
        state.audioContext.suspend();
        state.audioContext.close();
        state.audioContext = null;
    }
    state.selectedNoteIndex = -1;
    state.currentNoteIndex = 0;
    state.nextNoteTime = 0;
    drawStaff();
}

function exportJSON() {
    const logicalNotes = state.notes.map(note => {
        const parsed = parsePitchName(note.pitchName);
        return {
            pitch: note.pitchName,
            duration: note.type,
            measure: note.measure,
            beat: note.beat - note.measure * getTimeSignatureInfo(state.timeSignature).beatsPerMeasure,
            accidental: note.accidental
        };
    });

    const data = {
        notes: logicalNotes,
        keySignature: state.keySignature,
        timeSignature: state.timeSignature,
        bpm: state.bpm
    };
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'score.json';
    a.click();
    URL.revokeObjectURL(url);
}

function importJSON(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            const { beatsPerMeasure } = getTimeSignatureInfo(data.timeSignature || '4/4');

            state.notes = (data.notes || []).map(logicalNote => {
                const parsed = parsePitchName(logicalNote.pitch);
                const beat = logicalNote.measure * beatsPerMeasure + logicalNote.beat;
                return {
                    beat: beat,
                    pitch: parsed.pitch,
                    octave: parsed.octave,
                    pitchName: logicalNote.pitch,
                    type: logicalNote.duration,
                    accidental: logicalNote.accidental || 'none',
                    measure: logicalNote.measure,
                    halfSteps: getHalfStepsFromPitchName(logicalNote.pitch)
                };
            });

            state.notes.sort((a, b) => a.beat - b.beat);

            state.keySignature = data.keySignature || 'C';
            state.timeSignature = data.timeSignature || '4/4';
            state.bpm = data.bpm || 100;

            document.getElementById('key-signature').value = state.keySignature;
            document.getElementById('time-signature').value = state.timeSignature;
            document.getElementById('bpm').value = state.bpm;

            recalculateBeatPositions();
            drawStaff();
        } catch (err) {
            alert('导入失败：无效的JSON文件');
            console.error(err);
        }
    };
    reader.readAsText(file);
}

function clearAll() {
    if (confirm('确定要清空所有音符吗？')) {
        state.notes = [];
        state.selectedNoteIndex = -1;
        drawStaff();
    }
}

canvas.addEventListener('click', (e) => {
    if (state.isPlaying) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);

    const noteIndex = findNoteAtPosition(x, y);
    if (noteIndex >= 0) {
        state.selectedNoteIndex = noteIndex;
        drawStaff();
        return;
    }

    const validYMin = STAFF_POSITIONS[0].y - 10;
    const validYMax = STAFF_POSITIONS[STAFF_POSITIONS.length - 1].y + 10;
    if (y < validYMin || y > validYMax) {
        return;
    }

    const pitchInfo = getPitchFromY(y);
    const beat = getBeatFromX(x);

    const existingNote = state.notes.find(n => n.beat === beat);
    if (existingNote) {
        const idx = state.notes.indexOf(existingNote);
        state.notes.splice(idx, 1);
        state.notes.forEach((note, i) => {
            note.accidental = getAccidentalForNote(note.pitch, i);
        });
        recalculateBeatPositions();
    }

    addNote(beat, pitchInfo);
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedNoteIndex >= 0) {
            e.preventDefault();
            deleteSelectedNote();
        }
    }
    if (e.key === 'Escape') {
        state.selectedNoteIndex = -1;
        drawStaff();
    }
});

document.querySelectorAll('.note-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.note-type-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.currentNoteType = btn.dataset.type;
    });
});

document.querySelectorAll('.accidental-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.accidental-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.currentAccidental = btn.dataset.accidental;
    });
});

document.querySelector('.accidental-btn[data-accidental="none"]').classList.add('active');

document.getElementById('key-signature').addEventListener('change', (e) => {
    state.keySignature = e.target.value;
    state.notes.forEach((note, i) => {
        const parsed = parsePitchName(note.pitchName);
        note.accidental = getAccidentalForNote(parsed.pitch, i);
    });
    drawStaff();
});

document.getElementById('time-signature').addEventListener('change', (e) => {
    state.timeSignature = e.target.value;
    recalculateBeatPositions();
    drawStaff();
});

document.getElementById('bpm').addEventListener('change', (e) => {
    state.bpm = Math.max(40, Math.min(200, parseInt(e.target.value) || 100));
    e.target.value = state.bpm;
});

document.getElementById('play-btn').addEventListener('click', playScore);
document.getElementById('stop-btn').addEventListener('click', stopPlayback);
document.getElementById('export-btn').addEventListener('click', exportJSON);
document.getElementById('clear-btn').addEventListener('click', clearAll);

document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file').click();
});

document.getElementById('import-file').addEventListener('change', (e) => {
    if (e.target.files[0]) {
        importJSON(e.target.files[0]);
    }
    e.target.value = '';
});

drawStaff();
