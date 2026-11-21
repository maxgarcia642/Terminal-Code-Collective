# The shape of defect D2 from the 2018 Python collective, reduced to five lines:
# a function defined twice, where the second definition shadows the first and
# calls itself. Ruff reports it as F811 before the program is ever run.
def challenge27():
    print("the real story game")


def challenge27():
    challenge27()
