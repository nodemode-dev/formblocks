from app.cmd.registry import command
from app.services import model_info


@command(
    "model.info",
    "Model Information",
    "Read the model's name, author, file and library update, its counts (parts through every use, different parts, part and colour pairs, submodels, steps), its size in LDU, studs, bricks and millimetres, and its parts list.",
    kind="read",
)
def info(doc) -> dict:
    return model_info.info(doc)
