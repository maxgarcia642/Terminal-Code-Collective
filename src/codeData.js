// GENERATED FILE — DO NOT EDIT BY HAND.
//
// Produced by scripts/generate-codedata.mjs from the canonical collectives.
// Hand-editing this file recreates the four-copy drift documented in
// docs/adr/ADR-005-generated-embedded-copies.md: a fix landed in the canonical
// source would not reach the copy the website actually runs.
//
// Regenerate with:  npm run generate
// Source:           ./collectives
// Generated:        2026-11-21T08:08:56.386Z

// Python — Haas Hall Academy Bentonville, Fall 2018 (27 challenges)
// source: collectives/garcia_python_collective.py
// sha256: 7798de77083c61d6
export const pythonCode = `#!/usr/bin/env python3
"""
Haas Hall Academy Bentonville High School Fall 2018 - Python Challenges for Computer Science
=========================================================================
This file includes 27 challenges, each in its own function.
A main menu lets you choose which challenge to run.

Challenges:
  1.  List of Flavors
  2.  List of Numbers Command
  3.  Looping the Array
  4.  Input (Name, Age, Year of Birth)
  5.  The Missing Numbers
  6.  DNA Sequence Analysis
  7.  The Calculator
  8.  Range List of Divisibility by 7
  9.  Numbers & Letters Input
 10.  The Area of a Circle (Version 1)
 11.  Rock-Paper-Scissors Game
 12.  The Area of a Circle (Teacher's Version)
 13.  Password Validity
 14.  Dictionary Demonstration
 15.  Summing Two Random Numbers via Function
 16.  Temperature Conversion
 17.  Randomized Password Generator
 18.  MID-TERM WATCH PROGRAM (with Reaction Game, Current Time, Timer, Stopwatch, and a Turtle Clock)
 19.  List Value Returning Multiplication
 20.  The Euclidean Algorithm (GCD)
 21.  Add-to-10 Input String Qmarks
 22.  Prime Number Identification
 23.  DARK OUTSIDE?
 24.  Input Target Matching
 25.  Programming Choice – Heads or Tails (Typewriter Effect)
 26.  Roots of Quadratic Equations (with complex roots support)
 27.  FINAL PROJECT STORY GAME: THE TOP SECRET MISSION
"""

import time
import random
import sys
import string
import re
from math import sqrt, pi, atan2, radians, degrees
import datetime
# D1 FIX: turtle is imported lazily inside challenge18's turtle branch.
# Importing it here pulls in tkinter, which headless execution hosts do not
# ship, and the ImportError aborted the module before any challenge existed.
import cmath   # For complex math in Challenge 26

###########################################################################
# Runtime preamble (added during the 2026 repair pass)
#
# The original file assumed a live terminal: a human typing answers, and a
# reader watching text arrive one character at a time. Neither assumption
# holds on a remote execution host, where stdin is a fixed buffer and the
# wall clock is measured in seconds. These three helpers make the same
# programs run in both places without changing what any challenge does.
###########################################################################

INTERACTIVE = sys.stdin.isatty()

# Consecutive-EOF guard. Bounding output at the source is cheaper and more
# reliable than hoping the host kills the process in time.
_EOF_STREAK = 0
_EOF_LIMIT = 3

# D3 FIX: challenge 27 spends 232.4 s inside time.sleep(0.1) purely for effect.
# That is fine in a classroom and impossible on a metered executor.
TYPEWRITER_DELAY = 0.1 if INTERACTIVE else 0.0

# There are 72 further time.sleep() calls scattered through the challenges,
# 53 of them inside per-character narration loops. Rewriting each one would
# have meant touching code that is not defective - the sleeping is the point
# when a human is reading. Instead the call itself becomes a no-op when no
# terminal is attached, so every challenge keeps its original text and its
# original pacing wherever pacing can actually be perceived.
_real_sleep = time.sleep

def _guarded_sleep(seconds):
    if INTERACTIVE:
        _real_sleep(seconds)

time.sleep = _guarded_sleep

def type_out(text, end="\\n"):
    """Typewriter effect that costs nothing when no one is watching."""
    for ch in text:
        if TYPEWRITER_DELAY:
            time.sleep(TYPEWRITER_DELAY)
        sys.stdout.write(ch)
        sys.stdout.flush()
    if end:
        sys.stdout.write(end)
        sys.stdout.flush()

def safe_input(prompt="", default=""):
    """safe_input() that returns a default instead of raising when stdin is spent.

    D5-CLASS FIX: returning a default forever turns any menu loop into an
    unbounded one - the exact defect measured in the C++ collective, which
    emitted 582 MB in five seconds. After three consecutive reads with no
    input available, the program stops instead of spinning.
    """
    global _EOF_STREAK
    try:
        value = input(prompt)
        _EOF_STREAK = 0
        return value
    except EOFError:
        _EOF_STREAK += 1
        print(prompt + str(default) + "   [no input available]")
        if _EOF_STREAK >= _EOF_LIMIT:
            print("\\nStandard input exhausted; exiting cleanly rather than "
                  "looping. (This is the guard the original file lacked.)")
            sys.exit(0)
        return default


###########################################################################
# Challenge 1: LIST OF FLAVORS
###########################################################################
def challenge1():
    """
    Challenge 1: List of Flavors
    - Defines several flavor strings and prints various combinations.
    """
    print("\\nChallenge 1: LIST OF FLAVORS")
    print(" ")
    
    flavor0 = "Chocolate"
    flavor1 = "Strawberry"
    flavor2 = "Vanilla"
    flavor3 = "Rocky Road"
    flavor4 = "Mint"

    # Print different flavor pairs.
    print(flavor0 + " " + flavor1)
    print(flavor0 + " " + flavor2)
    print(flavor0 + " " + flavor3)
    print(flavor0 + " " + flavor4)
    print(flavor1 + " " + flavor2)
    print(flavor1 + " " + flavor3)
    print(flavor1 + " " + flavor4)
    print(flavor2 + " " + flavor3)
    print(flavor2 + " " + flavor4)
    print(flavor3 + " " + flavor4)
    print()

###########################################################################
# Challenge 2: LIST OF NUMBERS COMMAND
###########################################################################
def challenge2():
    """
    Challenge 2: List of Numbers Command
    - Demonstrates list manipulation (removing and inserting items).
    """
    print("\\nChallenge 2: LIST OF NUMBERS COMMAND")
    print(" ")
    
    myLIST = [1, 2, 3, 4]
    myLIST.remove(4)
    print("After removing 4:", myLIST)
    myLIST.remove(1)
    myLIST.insert(4, 4)
    print("After removing 1 and inserting 4 at index 4:", myLIST)
    myLIST.insert(0, 1)
    myLIST.insert(5, 5)
    print("After inserting 1 at beginning and 5 at index 5:", myLIST)
    myLIST.remove(5)
    myLIST.remove(1)
    myLIST.insert(2, 3)
    myLIST.insert(0, 2)
    print("Final list:", myLIST)
    print()

###########################################################################
# Challenge 3: LOOPING THE ARRAY
###########################################################################
def challenge3():
    """
    Challenge 3: Looping the Array
    - Iterates through a list of integers using a while loop.
    """
    print("\\nChallenge 3: LOOPING THE ARRAY")
    print(" ")
    
    Integers = [7, 3, 4, 3, 8, 2, 1, 1, 2, 7, 8]
    index = 0
    while index < len(Integers):
        print("Element at index", index, ":", Integers[index])
        index += 1
    print()

###########################################################################
# Challenge 4: INPUT (Name, Age, Year of Birth)
###########################################################################
def challenge4():
    """
    Challenge 4: Input (Name, Age, Year of Birth)
    - Reads user data and calculates the year in which the user will be 100.
    """
    print("\\nChallenge 4: INPUT")
    print(" ")
    
    name = safe_input("What is your name: ")
    print(" ")
    age = safe_input("What is your age: ")
    print(" ")
    year = safe_input("What was the year you were born?: ")
    print(" ")
    
    current_year = 2018
    difference = 100 - int(age)
    year_difference = current_year + int(difference)
    
    print(str(name) + ". In " + str(difference) + " years from now, in the")
    print("year " + str(year_difference) + ", you'll be 100 years old.")
    print()

###########################################################################
# Challenge 5: THE MISSING NUMBERS
###########################################################################
def challenge5():
    """
    Challenge 5: The Missing Numbers
    - Determines which numbers are missing in a provided list's range.
    """
    print("\\nChallenge 5: THE MISSING NUMBERS")
    print(" ")
    
    myList = [1, 2, 3, 5, 6, 7, 9, 10]
    print("Original list:", myList)
    print(" ")
    newList = [x for x in range(myList[0], myList[-1] + 1)]
    missing = list(set(newList) ^ set(myList))
    print("Missing numbers:", missing)
    print()

###########################################################################
# Challenge 6: DNA SEQUENCE ANALYSIS
###########################################################################
def challenge6():
    """
    Challenge 6: DNA Sequence Analysis
    - Prints a formatted DNA sequence.
    - Counts the occurrences of A, C, G, and T and computes the GC percentage.
    """
    print("\\nChallenge 6: DNA SEQUENCE ANALYSIS")
    print(" ")
    
    DNA = ("ACAAGATGCCATTGTCCCCCGGCCTCCTGCTGCTGCTGCTCTCCGGGGCCACGGCCACCGCTGCCCTGCCCCTGGAGGGTGGCCCCACCGGCCGAGACAGCGAGCATATGCAGGAAGCGGCAGGAATAAGGAAAAGCAGCCTCCTGACTTTCCTCGCTTGGTGGTTTGAGTGGACCTCCCAGGCCAGTGCCGGGCCCCTCATAGGAGAGGAAGCTCGGGAGGTGGCCAGGCGGCAGGAAGGCGCACCCCCCCAGCAATCCGCGCGCCGGGACAGAATGCCCTGCAGGAACTTCTTCTGGAAGACCTTCTCCTCCTGCAAATAAAACCTCACCCATGAATGCTCACGCAAGTTTAATTACAGACCTGAA")
    
    print("DNA Sequence:")
    # Print the DNA in segments for readability.
    print("ACAAGATGCCATTGTCCCCCGGCCTCCTGCTGCTGCTGCT")
    print("CTCCGGGGCCACGGCCACCGCTGCCCTGCCCCTGGAGGGT")
    print("GGCCCCACCGGCCGAGACAGCGAGCATATGCAGGAAGCGG")
    print("CAGGAATAAGGAAAAGCAGCCTCCTGACTTTCCTCGCTTG")
    print("GTGGTTTGAGTGGACCTCCCAGGCCAGTGCCGGGCCCCTC")
    print("ATAGGAGAGGAAGCTCGGGAGGTGGCCAGGCGGCAGGAAG")
    print("GCGCACCCCCCCAGCAATCCGCGCGCCGGGACAGAATGCC")
    print("CTGCAGGAACTTCTTCTGGAAGACCTTCTCCTCCTGCAAA")
    print("TAAAACCTCACCCATGAATGCTCACGCAAGTTTAATTACA")
    print("GACCTGAA")
    
    base_counts = {"A": 0, "C": 0, "G": 0, "T": 0}
    for base in DNA:
        if base in base_counts:
            base_counts[base] += 1

    print("\\nBase counts:")
    print("A =", base_counts["A"])
    print("C =", base_counts["C"])
    print("G =", base_counts["G"])
    print("T =", base_counts["T"])
    
    total = sum(base_counts.values())
    gc_percentage = ((base_counts["G"] + base_counts["C"]) / float(total)) * 100
    print("\\nGC Percentage: " + str(gc_percentage) + "%")
    print()

###########################################################################
# Challenge 7: THE CALCULATOR
###########################################################################
def challenge7():
    """
    Challenge 7: The Calculator
    - Accepts two numbers and an operation (ADD, SUB, MULTI, DIV, EXP, SQRT).
    - Performs the arithmetic operation and prints the result.
    """
    print("\\nChallenge 7: THE CALCULATOR")
    print("This calculator handles one operation at a time.")
    print("Operations: ADD, SUB, MULTI, DIV, EXP, SQRT")
    print("If using SQRT, type 'NONE' for the second number.")
    
    num1 = safe_input("Enter the first number: ")
    op = safe_input("Enter operation (ADD, SUB, MULTI, DIV, EXP, SQRT): ")
    num2 = safe_input("Enter the second number (or 'NONE' if SQRT): ")
    
    Number_One = int(num1)
    if op.upper() != "SQRT":
        Number_Two = int(num2)
    
    if op.upper() == "ADD":
        print("Result:", Number_One + Number_Two)
    elif op.upper() == "SUB":
        print("Result:", Number_One - Number_Two)
    elif op.upper() == "MULTI":
        print("Result:", Number_One * Number_Two)
    elif op.upper() == "DIV":
        print("Result:", Number_One / float(Number_Two))
        print("Or:", Number_One // Number_Two, "with a Remainder of", Number_One % Number_Two)
    elif op.upper() == "EXP":
        print("Result:", Number_One ** Number_Two)
    elif op.upper() == "SQRT" and num2.upper() == "NONE":
        print("Result:", sqrt(Number_One))
    else:
        print("Invalid operation.")
    print()

###########################################################################
# Challenge 8: RANGE LIST OF DIVISIBILITY BY 7
###########################################################################
def challenge8():
    """
    Challenge 8: Range List of Divisibility by 7
    - Prints every number from 14 to 199 that is divisible by 7.
    """
    print("\\nChallenge 8: RANGE LIST OF DIVISIBILITY BY 7")
    print("The range is from 14 to 199.")
    print("Numbers divisible by 7:")
    for x in range(14, 200):
        if x % 7 == 0:
            print(x)
    print()

###########################################################################
# Challenge 9: NUMBERS & LETTERS INPUT
###########################################################################
def challenge9():
    """
    Challenge 9: Numbers & Letters Input
    - Counts and prints the total letters (A–Z) and digits in an input sentence.
    - Optionally prints detailed counts.
    """
    print("\\nChallenge 9: NUMBERS & LETTERS INPUT")
    print("This program counts the CAPITAL letters and digits in your sentence.")
    
    letter_counts = {chr(i): 0 for i in range(65, 91)}  # A-Z
    digit_counts = {str(i): 0 for i in range(10)}
    
    User_Input = safe_input("Input your sentence here: ")
    for ch in User_Input:
        if ch in letter_counts:
            letter_counts[ch] += 1
        if ch in digit_counts:
            digit_counts[ch] += 1
    
    total_letters = sum(letter_counts.values())
    total_digits = sum(digit_counts.values())
    print("Total Letters =", total_letters)
    print("Total Digits =", total_digits)
    
    EXACT_INPUT = safe_input("Do you want detailed counts? (Yes/No): ")
    if EXACT_INPUT.lower() in ["yes", "yes."]:
        print("Detailed Letter Counts:")
        for key in sorted(letter_counts.keys()):
            print(f"{key} = {letter_counts[key]}")
        print("Detailed Digit Counts:")
        for key in sorted(digit_counts.keys()):
            print(f"{key} = {digit_counts[key]}")
    else:
        print("Detailed counts skipped.")
    print()

###########################################################################
# Challenge 10: THE AREA OF A CIRCLE (Version 1)
###########################################################################
def challenge10():
    """
    Challenge 10: The Area of a Circle (Version 1)
    - Calculates the area (A = πr²) for a given radius.
    """
    print("\\nChallenge 10: THE AREA OF A CIRCLE")
    Radius = safe_input("What is the radius of the circle?: ")
    Area = pi * (int(Radius) ** 2)
    print("The Area of the Circle is:", Area)
    print()

###########################################################################
# Challenge 11: ROCK-PAPER-SCISSORS GAME
###########################################################################
def challenge11():
    """
    Challenge 11: Rock-Paper-Scissors Game
    - Simulates a game of Rock-Paper-Scissors between the user and the computer.
    """
    print("\\nChallenge 11: ROCK-PAPER-SCISSORS GAME")
    Question = safe_input("Are you ready? (Yes/No): ")
    if Question.strip().lower() == "no":
        print("Well, too bad!")
    print("Rock, Paper, Scissors...")
    The_Choice = safe_input("Make your choice: ")
    computerList = ["Rock", "Paper", "Scissors"]
    Computer_Choice = random.choice(computerList)
    print("The Computer chose", Computer_Choice + "!")
    if The_Choice == "Rock":
        if Computer_Choice == "Rock":
            print("IT'S A TIE!")
        elif Computer_Choice == "Paper":
            print("YOU LOSE!")
        else:
            print("YOU WIN!")
    elif The_Choice == "Paper":
        if Computer_Choice == "Rock":
            print("YOU WIN!")
        elif Computer_Choice == "Paper":
            print("IT'S A TIE!")
        else:
            print("YOU LOSE!")
    elif The_Choice == "Scissors":
        if Computer_Choice == "Rock":
            print("YOU LOSE!")
        elif Computer_Choice == "Paper":
            print("YOU WIN!")
        else:
            print("IT'S A TIE!")
    else:
        print("Invalid choice.")
    print()

###########################################################################
# Challenge 12: THE AREA OF A CIRCLE (Teacher's Version)
###########################################################################
def challenge12():
    """
    Challenge 12: The Area of a Circle (Teacher's Version)
    - Another version for calculating the area of a circle.
    """
    print("\\nChallenge 12: THE AREA OF A CIRCLE (Teacher's Version)")
    Radius_teacher = int(safe_input("What is the radius of the circle?: "))
    Area_teacher = pi * (Radius_teacher ** 2)
    print("The Area of the Circle is:", Area_teacher)
    print()

###########################################################################
# Challenge 13: PASSWORD VALIDITY
###########################################################################
def challenge13():
    """
    Challenge 13: Password Validity
    - Checks if an input password meets multiple criteria (uppercase, lowercase,
      digit, special character, and length).
    """
    print("\\nChallenge 13: PASSWORD VALIDITY")
    print("Required Criteria:")
    print(" - At least one uppercase letter")
    print(" - At least one lowercase letter")
    print(" - At least one digit")
    print(" - At least one special character (common ones)")
    print(" - Length between 8 and 14 characters")
    
    User_Password = safe_input("Enter your Password: ")
    Password_Length = len(User_Password)
    special_characters_pattern = r"[\`~!@#$%^&*_\\-=\\+\\[\\]\\{\\}\\\\|:;\\"'<,>\\./\\?]"
    valid = True
    if not re.search(r"[A-Z]", User_Password):
        print("Invalid: Missing an uppercase letter.")
        valid = False
    if not re.search(r"[a-z]", User_Password):
        print("Invalid: Missing a lowercase letter.")
        valid = False
    if not re.search(r"[0-9]", User_Password):
        print("Invalid: Missing a digit.")
        valid = False
    if not re.search(special_characters_pattern, User_Password):
        print("Invalid: Missing a special character.")
        valid = False
    if Password_Length < 8:
        print("Invalid: Password too short.")
        valid = False
    if Password_Length > 14:
        print("Invalid: Password too long.")
        valid = False
    if valid:
        print("The Password is valid.")
    print()

###########################################################################
# Challenge 14: DICTIONARY DEMONSTRATION
###########################################################################
def challenge14():
    """
    Challenge 14: Dictionary Demonstration
    - Demonstrates basic dictionary operations: creation, access, update,
      iteration, and deletion.
    """
    print("\\nChallenge 14: DICTIONARY DEMONSTRATION")
    thisdict = {"brand": "Ford", "model": "Mustang", "year": 1964}
    print("Initial dictionary:", thisdict)
    safe_input("Press Enter to continue...")
    print("Access 'model':", thisdict["model"])
    safe_input("Press Enter to continue...")
    print("Access 'brand' using get():", thisdict.get("brand"))
    safe_input("Press Enter to continue...")
    print("Access 'year' using get():", thisdict.get("year"))
    safe_input("Press Enter to continue...")
    thisdict["year"] = 2018  # Update the year.
    print("Updated 'year':", thisdict.get("year"))
    safe_input("Press Enter to continue...")
    print("Iterate through keys:")
    for key in thisdict:
        print(key, "=", thisdict[key])
    safe_input("Press Enter to continue...")
    print("Iterate through values:")
    for value in thisdict.values():
        print(value)
    safe_input("Press Enter to continue...")
    print("Iterate through items:")
    for key, value in thisdict.items():
        print(key, value)
    safe_input("Press Enter to continue...")
    if "model" in thisdict:
        print("Yes, 'model' is a key in the dictionary.")
    safe_input("Press Enter to continue...")
    print("Dictionary length:", len(thisdict))
    safe_input("Press Enter to continue...")
    thisdict["color"] = "red"
    print("After adding 'color':", thisdict)
    safe_input("Press Enter to continue...")
    del thisdict["model"]
    print("After deleting 'model':", thisdict)
    safe_input("Press Enter to continue...")

###########################################################################
# Challenge 15: SUMMING TWO RANDOM NUMBERS VIA FUNCTION
###########################################################################
def challenge15():
    """
    Challenge 15: Summing Two Random Numbers
    - Generates two random numbers (0 to 1,000,000) and sums them using a function.
    """
    print("\\nChallenge 15: SUMMING TWO RANDOM NUMBERS")
    rand = random.randint(0, 1000000)
    randtwo = random.randint(0, 1000000)
    print("First number:", rand)
    print("Second number:", randtwo)
    
    def sumOftwo(x, y):
        # Returns the sum of x and y.
        return x + y
    
    print("Equation: {} + {}".format(rand, randtwo))
    answer = sumOftwo(rand, randtwo)
    print("Sum:", answer)
    print()

###########################################################################
# Challenge 16: TEMPERATURE CONVERSION
###########################################################################
def challenge16():
    """
    Challenge 16: Temperature Conversion
    - Converts an input temperature from one scale to another (F, C, or K).
    """
    print("\\nChallenge 16: TEMPERATURE CONVERSION")
    print("Available scales: Fahrenheit (F), Celsius (C), Kelvin (K)")
    
    Temperature = safe_input("Input Temperature with scale (e.g., 21F): ")
    Scale_Convert = safe_input("Convert to (F, C, or K): ")
    
    # If already in the desired scale, do nothing.
    if 'F' in Temperature and Scale_Convert.upper() == 'F':
        print("Already in Fahrenheit:", Temperature[:-1] + " F")
    elif 'C' in Temperature and Scale_Convert.upper() == 'C':
        print("Already in Celsius:", Temperature[:-1] + " C")
    elif 'K' in Temperature and Scale_Convert.upper() == 'K':
        print("Already in Kelvin:", Temperature[:-1] + " K")
    
    # Perform conversions.
    if 'F' in Temperature and Scale_Convert.upper() == 'C':
        tempC = (int(Temperature[:-1]) - 32) * 5/9
        print("Converted Temperature:", tempC, "Celsius")
    if 'F' in Temperature and Scale_Convert.upper() == 'K':
        tempK = (int(Temperature[:-1]) - 32) * 5/9 + 273.15
        print("Converted Temperature:", tempK, "Kelvin")
    if 'C' in Temperature and Scale_Convert.upper() == 'F':
        tempF = int(Temperature[:-1]) * 1.8 + 32
        print("Converted Temperature:", tempF, "Fahrenheit")
    if 'C' in Temperature and Scale_Convert.upper() == 'K':
        tempK = int(Temperature[:-1]) + 273.15
        print("Converted Temperature:", tempK, "Kelvin")
    if 'K' in Temperature and Scale_Convert.upper() == 'F':
        tempF = ((int(Temperature[:-1]) - 273.15) * 1.8) + 32
        print("Converted Temperature:", tempF, "Fahrenheit")
    if 'K' in Temperature and Scale_Convert.upper() == 'C':
        tempC = int(Temperature[:-1]) - 273.15
        print("Converted Temperature:", tempC, "Celsius")
    print()

###########################################################################
# Challenge 17: RANDOMIZED PASSWORD GENERATOR
###########################################################################
def challenge17():
    """
    Challenge 17: Randomized Password Generator
    - Generates a random password that meets criteria.
    - Optionally allows the inclusion of a custom word.
    """
    print("\\nChallenge 17: RANDOMIZED PASSWORD GENERATOR")
    Set_Word = safe_input("Do you want a certain word included? (Yes or No): ")
    if Set_Word.lower() not in ['yes', 'no']:
        print("Input not recognized.")
    elif Set_Word.lower() == 'no':
        print("\\n-----------------------------------\\nYour password is:")
        characters = string.ascii_letters + string.punctuation + string.digits
        password = "".join(random.choice(characters) for _ in range(random.randint(8, 14)))
        print(password)
    elif Set_Word.lower() == 'yes':
        set_word = safe_input("Enter your set word (less than 15 characters): ")
        remaining_length = random.randint(8, 14) - len(set_word)
        print("\\n-----------------------------------\\nYour password is:")
        characters = string.ascii_letters + string.punctuation + string.digits
        password = set_word + "".join(random.choice(characters) for _ in range(max(1, remaining_length)))
        print(password)
    print()

###########################################################################
# Challenge 18: MID-TERM WATCH PROGRAM (with Turtle Clock)
###########################################################################
def challenge18():
    """
    Challenge 18: MID-TERM WATCH PROGRAM
    - Provides 5 modes:
        • Game (Reaction Time)
        • Current Time (supports US time zones)
        • Timer (with option for fixed duration or manual-stop, which continuously updates)
        • Stopwatch (continuously displays elapsed time until interrupted)
        • Turtle Clock (a graphical moving clock using the Turtle module)
    """
    print("\\nChallenge 18: MID-TERM WATCH PROGRAM")
    print("Modes available:")
    print("  1. Game (Reaction Time Game)")
    print("  2. Current Time")
    print("  3. Timer")
    print("  4. Stopwatch")
    print("  5. Turtle Clock")
    print(" ")
    
    choice = safe_input("Enter your mode (Game, Current, Timer, Stopwatch, Turtle): ").strip().lower()
    
    if choice == "game":
        # Reaction Time Game:
        print("\\n--- Reaction Time Game ---")
        safe_input("Press Enter to start the countdown...")
        countdown = random.randint(2, 5)
        for i in range(countdown, 0, -1):
            time.sleep(1)
            print(str(i) + "...")
        start = time.time()
        safe_input("REACT! Press Enter as fast as you can.")
        elapsed = time.time() - start
        print("Your reaction time is: {:.3f} seconds.".format(elapsed))
        
    elif choice == "current":
        # Current Time with US Time Zones:
        print("\\n--- Current Time ---")
        tz_choice = safe_input("Choose a US Time Zone (Eastern, Central, Mountain, Pacific): ").strip().lower()
        # Define offsets relative to UTC (assuming standard time):
        offsets = {"eastern": -5, "central": -6, "mountain": -7, "pacific": -8}
        if tz_choice in offsets:
            now_utc = datetime.datetime.utcnow()
            # Create a new time by adding the offset hours:
            tz_time = now_utc.replace(tzinfo=datetime.timezone.utc)  \\
                      .astimezone(datetime.timezone(datetime.timedelta(hours=offsets[tz_choice])))
            print("Current Date:", tz_time.strftime("%m-%d-%Y"))
            print("Current Time:", tz_time.strftime("%H:%M:%S"), "(" + tz_choice.capitalize() + ")")
        else:
            print("Time Zone not recognized. Showing UTC time:")
            now = datetime.datetime.utcnow()
            print("Date:", now.strftime("%m-%d-%Y"))
            print("Time:", now.strftime("%H:%M:%S"))
        
    elif choice == "timer":
        # Timer mode: choose fixed duration or manual-stop.
        print("\\n--- Timer ---")
        mode = safe_input("Enter 'fixed' for a fixed duration or 'manual' to stop when you choose: ").strip().lower()
        if mode == "fixed":
            duration = int(safe_input("Enter timer duration in seconds: "))
            print("Timer starting...")
            for sec in range(duration, 0, -1):
                print(f"{sec} seconds remaining...")
                time.sleep(1)
            print("Time's up!")
        elif mode == "manual":
            print("Manual timer started. (Press Ctrl+C to stop and see elapsed time.)")
            start = time.time()
            try:
                while True:
                    elapsed = time.time() - start
                    # Print the elapsed time on the same line.
                    sys.stdout.write("\\rElapsed time: {:.3f} seconds".format(elapsed))
                    sys.stdout.flush()
                    time.sleep(1)
            except KeyboardInterrupt:
                print("\\nTimer stopped.")
        else:
            print("Invalid timer mode.")
    
    elif choice == "stopwatch":
        # Stopwatch mode: continuously print elapsed time until user interrupts.
        print("\\n--- Stopwatch ---")
        safe_input("Press Enter to start the stopwatch... (Press Ctrl+C to stop)")
        start = time.time()
        # D4 FIX: bounded by default. Ctrl+C still works when a terminal is
        # attached; when one is not, the loop terminates on its own instead of
        # running until the host kills it.
        limit = 10 if INTERACTIVE else 3
        try:
            for _ in range(limit):
                elapsed = time.time() - start
                sys.stdout.write("\\rElapsed time: {:.3f} seconds".format(elapsed))
                sys.stdout.flush()
                if INTERACTIVE:
                    time.sleep(1)
            print("\\nStopwatch stopped after {} ticks.".format(limit))
        except KeyboardInterrupt:
            print("\\nStopwatch stopped.")
    
    elif choice == "turtle":
        # Turtle Clock: displays a digital clock that updates every second.
        print("\\n--- Turtle Clock ---")
        print("A Turtle window will open. Close it to return to the menu.")
        try:
            import turtle  # D1 FIX: imported here, not at module scope
        except ImportError:
            print("Turtle graphics are unavailable in this environment "
                  "(no tkinter). Showing a text clock instead.")
            print(datetime.datetime.now().strftime("    %H:%M:%S"))
            print()
            return

        def turtle_clock():
            wn = turtle.Screen()
            wn.title("Turtle Clock")
            wn.setup(width=400, height=400)
            t = turtle.Turtle()
            t.hideturtle()
            t.speed(0)
            def draw_clock():
                t.clear()
                now = datetime.datetime.now()
                time_str = now.strftime("%H:%M:%S")
                t.penup()
                t.goto(0, 0)
                t.write(time_str, align="center", font=("Courier", 24, "normal"))
                wn.ontimer(draw_clock, 1000)
            draw_clock()
            wn.mainloop()
        turtle_clock()
    else:
        print("Invalid mode selected.")
    print()

###########################################################################
# Challenge 19: LIST VALUE RETURNING MULTIPLICATION
###########################################################################
def challenge19():
    """
    Challenge 19: List Value Returning Multiplication
    - Defines a list of numbers.
    - Uses functions that simply return their argument.
    - Multiplies the first five numbers and prints the result.
    """
    print("\\nChallenge 19: LIST VALUE RETURNING MULTIPLICATION")
    nums = [18, 2, 4, -2, 5, -7]
    print("Original list:", nums)
    
    def number_one(a): return a
    def number_two(b): return b
    def number_three(c): return c
    def number_four(d): return d
    def number_five(e): return e

    product = (number_one(nums[0]) * number_two(nums[1]) *
               number_three(nums[2]) * number_four(nums[3]) *
               number_five(nums[4]))
    print("Product of the first five numbers is:", product)
    print()

###########################################################################
# Challenge 20: THE EUCLIDEAN ALGORITHM (GCD)
###########################################################################
def challenge20():
    """
    Challenge 20: The Euclidean Algorithm (GCD)
    - Recursively computes the greatest common divisor of two numbers.
    """
    print("\\nChallenge 20: THE EUCLIDEAN ALGORITHM")
    a_val = safe_input("Enter your first number: ")
    b_val = safe_input("Enter your second number: ")
    
    def GCD(a, b):
        # Base condition: if b is 0, return a.
        if b == 0:
            return a
        else:
            return GCD(b, a % b)
    
    print("The GCD of " + str(a_val) + " and " + str(b_val) + " is:")
    print(GCD(int(a_val), int(b_val)))
    print()

###########################################################################
# Challenge 21: ADD TO 10 INPUT STRING QMARKS
###########################################################################
def challenge21():
    """
    Challenge 21: Add-to-10 Input String Qmarks
    - Checks a string to see if, when digits appear, a digit and its predecessor sum to 10 with exactly 3 question marks between.
    """
    print("\\nChallenge 21: ADD TO 10 INPUT STRING QMARKS")
    print("[Enter a string; if a digit plus the previous digit equals 10, there must be exactly 3 question marks in between.]")
    st1 = safe_input("What's your string?: ")
    def Qmark(s):
        qnum = 0
        digi = 0
        has10 = False
        for char in s:
            if char.isdigit():
                if int(char) + digi == 10:
                    if qnum != 3:
                        return 'false'
                    has10 = True
                digi = int(char)
                qnum = 0
            elif char == '?':
                qnum += 1
        return 'true' if has10 else 'false'
    result = Qmark(st1)
    print('"' + st1 + '" =>', result)
    print()

###########################################################################
# Challenge 22: PRIME NUMBER IDENTIFICATION
###########################################################################
def challenge22():
    """
    Challenge 22: Prime Number Identification
    - Determines if a given number is prime.
    """
    print("\\nChallenge 22: PRIME NUMBER IDENTIFICATION")
    num_input = safe_input("What's your number?: ")
    num = int(num_input)
    is_prime = True
    if num < 2:
        is_prime = False
    else:
        for div in range(2, num):
            if num % div == 0:
                is_prime = False
                break
    if is_prime:
        print(str(num) + " is a Prime Number.")
    else:
        print(str(num) + " is not a Prime Number.")
    print()

###########################################################################
# Challenge 23: DARK OUTSIDE (with US Time Zone option)
###########################################################################
def challenge23():
    """
    Challenge 23: Dark Outside
    - Determines if it is dark outside, allowing the user to choose a US time zone.
    - (Dark is defined as hour ≥ 18 or < 6.)
    """
    print("\\nChallenge 23: DARK OUTSIDE")
    tz_choice = safe_input("Choose a US Time Zone (Eastern, Central, Mountain, Pacific): ").strip().lower()
    # Offsets relative to UTC (standard time, no DST)
    offsets = {"eastern": -5, "central": -6, "mountain": -7, "pacific": -8}
    if tz_choice in offsets:
        utc_now = datetime.datetime.utcnow()
        # Create a timezone-adjusted time:
        tz_time = utc_now + datetime.timedelta(hours=offsets[tz_choice])
        hour = tz_time.hour
        print("The current time in", tz_choice.capitalize(), "is", tz_time.strftime("%H:%M:%S"))
    else:
        print("Time zone not recognized; using system local time.")
        hour = datetime.datetime.now().hour
    if hour >= 18 or hour < 6:
        print("It is dark outside.")
    else:
        print("It's light outside.")
    print()

###########################################################################
# Challenge 24: INPUT TARGET MATCHING
###########################################################################
def challenge24():
    """
    Challenge 24: Input Target Matching
    - Randomly generates text until it exactly matches the target string.
    - Prints each generation with a small delay.
    """
    print("\\nChallenge 24: INPUT TARGET MATCHING")
    possibleCharacters = string.ascii_uppercase + string.ascii_lowercase + string.digits + " ~\`!@#$%^&*()_-+={}[]|\\\\:;\\"<,>.?/"
    target = safe_input("Enter your Target Text: ")
    print("\\n------------------------------------------\\n")
    attemptThis = "".join(random.choice(possibleCharacters) for i in range(len(target)))
    generation = 0
    completed = False
    while not completed:
        print(attemptThis)
        attemptNext = ""
        completed = True
        for i in range(len(target)):
            if attemptThis[i] != target[i]:
                completed = False
                attemptNext += random.choice(possibleCharacters)
            else:
                attemptNext += target[i]
        generation += 1
        attemptThis = attemptNext
        time.sleep(0.009)
    print("\\n------------------------------------------\\n")
    if generation != 1:
        print("Target Text matched! That took " + str(generation) + " generations.")
    else:
        print("Target Text matched! That took " + str(generation) + " generation.")
    print()

###########################################################################
# Challenge 25: PROGRAMMING CHOICE – HEADS OR TAILS (Typewriter Effect)
###########################################################################
def challenge25():
    """
    Challenge 25: Programming Choice – Heads or Tails
    - Simulates a coin flip and prints the result letter-by-letter.
    """
    print("\\nChallenge 25: PROGRAMMING CHOICE – HEADS OR TAILS")
    chosen_side = safe_input("Heads or Tails?: ")
    coin_side = random.randint(1, 2)  # 1 = Heads, 2 = Tails
    if coin_side == 1 and chosen_side == 'Heads':
        print("___________________________\\n")
        announcement = 'You got Heads...'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n")
        announcement = 'YOU WIN!'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("")
    elif coin_side == 1 and chosen_side == 'Tails':
        print("___________________________\\n")
        announcement = 'You got Heads...'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n")
        announcement = 'YOU LOSE!'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("")
    elif coin_side == 2 and chosen_side == 'Heads':
        print("___________________________\\n")
        announcement = 'You got Tails...'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n")
        announcement = 'YOU LOSE!'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("")
    elif coin_side == 2 and chosen_side == 'Tails':
        print("___________________________\\n")
        announcement = 'You got Tails...'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n")
        announcement = 'YOU WIN!'
        for char in announcement:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("")
    print()

###########################################################################
# Challenge 26: ROOTS OF QUADRATIC EQUATIONS
###########################################################################
def challenge26():
    """
    Challenge 26: Roots of Quadratic Equations
    - Solves a quadratic equation ax^2 + bx + c = 0.
    - If the discriminant is negative, it computes complex roots.
    """
    print("\\nChallenge 26: ROOTS OF QUADRATIC EQUATIONS")
    print("Equation: ax^2 + bx + c")
    a_val = float(safe_input("Enter a: "))
    b_val = float(safe_input("Enter b: "))
    c_val = float(safe_input("Enter c: "))
    print("")
    discriminant = (b_val ** 2) - (4 * a_val * c_val)
    if discriminant > 0:
        x1 = ((-b_val) + sqrt(discriminant)) / (2 * a_val)
        x2 = ((-b_val) - sqrt(discriminant)) / (2 * a_val)
        print("There are 2 real roots: %f and %f" % (x1, x2))
    elif discriminant == 0:
        x = (-b_val) / (2 * a_val)
        print("There is one real root:", x)
    else:
        # Use cmath to calculate complex roots when discriminant is negative.
        x1 = ((-b_val) + cmath.sqrt(discriminant)) / (2 * a_val)
        x2 = ((-b_val) - cmath.sqrt(discriminant)) / (2 * a_val)
        print("There are 2 complex roots: {} and {}".format(x1, x2))
    print()

###########################################################################
# Challenge 27: FINAL PROJECT STORY GAME: THE TOP SECRET MISSION
###########################################################################
def challenge27():
    """
    Challenge 27: Final Project Story Game: THE TOP SECRET MISSION
    - Displays a dramatic story game with dialogue printed in typewriter style.
    """
    print("\\nChallenge 27: FINAL PROJECT STORY GAME: THE TOP SECRET MISSION")
    print(" ______________________________________________________")
    print("| The Final Project Story Game: THE TOP SECRET MISSION |")
    print("|______________________________________________________|___________________________________________________________________________________")
    print(" ")
    
    # Begin mission dialogue (typewriter effect)
    dialogue = ("It's currently 9:30 PM as it's dark and foggy out. You've made your arrival at an abandoned amusement park.")
    type_out(dialogue, end="")
    
    dialogue = (" After 5 minutes of looking around, you then find your assigned location where you're supposed to meet with your contact.")
    print("\\n\\n")
    type_out(dialogue, end="")
    
    dialogue = (" As you make your way to the left side of an old rusty ferris wheel, you see an unknown figure wearing a black trenchcoat who seems to be waiting for someone.")
    print("\\n\\n")
    type_out(dialogue, end="")
    
    dialogue = ('"That must be him..."')
    print("\\n\\n")
    type_out(dialogue, end="")
    
    dialogue = (" You're perfectly just in time and on schedule. However, you've got to be quick about this. "
                "You could potentially put the entire mission in jeopardy and who knows who else could be there?")
    print("\\n\\n")
    type_out(dialogue, end="")
    
    dialogue = (" You walk up and interact with your contact.")
    print("\\n\\n")
    type_out(dialogue, end="")
    
    # Reaction event – user must answer quickly
    print("\\n\\n--- REACTION EVENT ---")
    start = time.time()
    codename = safe_input('"Who are you?" ')
    print("")
    print('"What is the passcode?"')
    code = safe_input()   # User types the passcode
    end = time.time()
    elapsed = end - start
    Agentname = codename.split()
    codename_final = "Agent " + (Agentname[-1] if Agentname else "Unknown")
    
    if elapsed > 10:
        # User took too long – mission failure path.
        dialogue = '"Ah, ' + codename_final + ', so it is you."'
        print("")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"It has been quite some time..."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"But let us get that out of the way for now."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"As you know, I have managed to gather intel on the whereabouts of a destructive '
                    'Russian nuclear bomb that is hidden somewhere in The United States."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"Fortunately for me, after years of searching and tracking it down, I have found that it is in '
                    'a top secret warehouse facility located in Alaska."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"And of course, I was told that you, out of all people, were the right person for the job."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"Look, we do not have much time to spare and I think we might have been follo-"')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush() 
        print("\\n\\n")
        print('"DO NOT EVEN BOTHER RUNNING! WE GOT YOU SURROUNDED!!!"')
        time.sleep(8)
        dialogue = "MISSION FAILED."
        print("\\n")
        for char in dialogue:
            time.sleep(0.7)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n")
    else:
        # User answered fast enough – mission continues.
        dialogue = '"Ah, ' + codename_final + ', so it is you."'
        print("")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"It has been quite some time..."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"But let us get that out of the way for now."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"As you know, I have managed to gather intel on the whereabouts of a destructive '
                    'Russian nuclear bomb that is hidden somewhere in The United States."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"Fortunately for me, after years of searching and tracking it down, I have found that it is in '
                    'a top secret warehouse facility located in Alaska."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"And of course, I was told that you, out of all people, were the right person for the job."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"Look, we do not have much time to spare and I think we might have been followed..."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"Just take this paper, it has the exact location and coordinates of where that facility is."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"And also take this too. It is a device I have programmed myself which would be able to defuse the bomb."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "You hear people approaching from behind the carnival games."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n\\n")
        print('"They are here. We got to leave now!"')
        time.sleep(5)
        dialogue = "The Amusement Park Information Extraction Objective was a success."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "You've managed to barely escape and make it out alive with the classified information."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        time.sleep(8)
        print("\\n")
        title = "_____________________________________________________"
        for char in title:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        title = "-----------COMMENCING OPERATION: ESPIONAGE-----------"
        print("\\n")
        for char in title:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        title = "_____________________________________________________"
        print("\\n")
        for char in title:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "Day 4 since the information extraction..."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "It is currently dusk and snowing heavily out."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"Ok, let us go over this one more time ' + codename_final +
                    ', you currently have some spy equipment, the location coordinates of the military facility, and a bomb disarming device."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"Now keep in mind that since this is a top secret stealth infiltration mission, you will have to go in alone. '
                    'And if you are captured, the government will deny any involvement."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = ('"And remember, you must input the passcode \\'Encryption\\' into the bomb disarming device."')
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        
        print("\\n\\n")
        print('"FIVE MINUTES UNTIL DROPOFF!"')
        print("\\n")
        dialogue = ('"I am afraid this is where we part ways... Good luck, ' + codename_final +
                    '. This country depends on you."')
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "You make a parachute landing outside of the facility and break into the secret military base."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "After sneaking around for a while, you find the lethal nuclear bomb."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = '"So that must be it..."'
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "You attach the bomb disarming device to the explosive."
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        dialogue = "There's not enough time!"
        print("\\n")
        for char in dialogue:
            time.sleep(0.1)
            sys.stdout.write(char)
            sys.stdout.flush()
        print("\\n")
        print("____________________________________________")
        Passcode = safe_input("Enter the passcode: ")
        if Passcode == "Encryption":
            print("\\n____________________________________________\\n")
            characters = string.ascii_letters + string.punctuation + string.digits
            Access_Code = "".join(random.choice(characters) for _ in range(random.randint(25, 40)))
            possibleCharacters = string.ascii_uppercase + string.ascii_lowercase + string.digits + string.punctuation
            attempThis = "".join(random.choice(possibleCharacters) for _ in range(len(Access_Code)))
            completed = False
            while not completed:
                print(attempThis)
                attemptNext = ""
                completed = True
                for i in range(len(Access_Code)):
                    if attempThis[i] != Access_Code[i]:
                        completed = False
                        attemptNext += random.choice(possibleCharacters)
                    else:
                        attemptNext += Access_Code[i]
                attempThis = attemptNext
                time.sleep(0.009)
            print("\\n____________________________________________\\n")
            # Generate a random time (for dramatic effect)
            Random_Bomb_Time = random.randint(1, 20)
            Time_Left = str(Random_Bomb_Time)
            if int(Time_Left) == 1:
                print(" ____________________")
                dialogue = "|      " + Time_Left + " second      |"
                for char in dialogue:
                    time.sleep(0.1)
                    sys.stdout.write(char)
                    sys.stdout.flush()
                print("\\n|____________________|")
            else:
                print(" ______________________")
                dialogue = "|      " + Time_Left + " seconds      |"
                for char in dialogue:
                    time.sleep(0.1)
                    sys.stdout.write(char)
                    sys.stdout.flush()
                print("\\n|______________________|")
            time.sleep(5)
            print("\\n")
            time.sleep(4)
            print(" ______________________")
            dialogue = "|ACCESS CODE AUTHORIZED|"
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            print("\\n|______________________|")
            print("\\n")
            time.sleep(3)
            print("___________________________")
            print("")
            dialogue = "      BOMB DEFUSED"
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            print("\\n___________________________")
            print("\\n")
            time.sleep(5)
            dialogue = "You stopped the bomb with " + Time_Left + " seconds left!"
            print("\\n")
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            dialogue = " You saved the world."
            print("\\n")
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            time.sleep(5)
            dialogue = "MISSION ACCOMPLISHED."
            print("\\n")
            for char in dialogue:
                time.sleep(0.7)
                sys.stdout.write(char)
                sys.stdout.flush()
            print("\\n")
        else:
            print("\\n")
            print("________________________________")
            dialogue = "  W R O N G   P A S S C O D E   "
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            print("\\n________________________________")
            time.sleep(5)
            print("\\n")
            print(" ______________")
            print("|  0 seconds   |")
            print("|______________|")
            print("\\n")
            time.sleep(3)
            print(" ___________________")
            dialogue = "|  BOMB DETONATED   |"
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            print("\\n|___________________|")
            print("\\n")
            time.sleep(5)
            dialogue = "You failed to stop the bomb. The nuclear blast decimated everything."
            print("\\n")
            for char in dialogue:
                time.sleep(0.1)
                sys.stdout.write(char)
                sys.stdout.flush()
            time.sleep(5)
            dialogue = "MISSION FAILED."
            print("\\n")
            for char in dialogue:
                time.sleep(0.7)
                sys.stdout.write(char)
                sys.stdout.flush()
            print("\\n")
    print()

# D2 FIX: a second def challenge27() stood here. It shadowed the real one
# above and called itself, so selecting challenge 27 raised RecursionError.
# Removed; the single definition above is the working one.

###########################################################################
# Main Menu: Challenge Selector
###########################################################################
def main_menu():
    """
    Main Menu:
    - Displays the challenge numbers with their names.
    - Lets the user choose which challenge to run.
    - The user may run challenges one-by-one, in any order, or exit.
    """
    # Define a dictionary mapping challenge numbers (as strings)
    # to a tuple of (function, "Challenge Title").
    challenges = {
        "1": (challenge1, "LIST OF FLAVORS"),
        "2": (challenge2, "LIST OF NUMBERS COMMAND"),
        "3": (challenge3, "LOOPING THE ARRAY"),
        "4": (challenge4, "INPUT (Name, Age, Year of Birth)"),
        "5": (challenge5, "THE MISSING NUMBERS"),
        "6": (challenge6, "DNA SEQUENCE ANALYSIS"),
        "7": (challenge7, "THE CALCULATOR"),
        "8": (challenge8, "RANGE LIST OF DIVISIBILITY BY 7"),
        "9": (challenge9, "NUMBERS & LETTERS INPUT"),
        "10": (challenge10, "THE AREA OF A CIRCLE (Version 1)"),
        "11": (challenge11, "ROCK-PAPER-SCISSORS GAME"),
        "12": (challenge12, "THE AREA OF A CIRCLE (Teacher's Version)"),
        "13": (challenge13, "PASSWORD VALIDITY"),
        "14": (challenge14, "DICTIONARY DEMONSTRATION"),
        "15": (challenge15, "SUMMING TWO RANDOM NUMBERS"),
        "16": (challenge16, "TEMPERATURE CONVERSION"),
        "17": (challenge17, "RANDOMIZED PASSWORD GENERATOR"),
        "18": (challenge18, "MID-TERM WATCH PROGRAM"),
        "19": (challenge19, "LIST VALUE RETURNING MULTIPLICATION"),
        "20": (challenge20, "THE EUCLIDEAN ALGORITHM (GCD)"),
        "21": (challenge21, "ADD TO 10 INPUT STRING QMARKS"),
        "22": (challenge22, "PRIME NUMBER IDENTIFICATION"),
        "23": (challenge23, "DARK OUTSIDE"),
        "24": (challenge24, "INPUT TARGET MATCHING"),
        "25": (challenge25, "HEADS OR TAILS (Typewriter Effect)"),
        "26": (challenge26, "ROOTS OF QUADRATIC EQUATIONS"),
        "27": (challenge27, "FINAL PROJECT STORY GAME: THE TOP SECRET MISSION"),
    }
    
    while True:
        print("\\n====================================")
        print("     Haas Hall Academy Bentonville High School Fall 2018 - Python Challenges for Computer Science")
        print("====================================")
        print("Select a challenge to run:")
        for num in sorted(challenges.keys(), key=lambda x: int(x)):
            # Print both the challenge number and its title.
            print("  " + num + ". " + challenges[num][1])
        print("  0. Exit")
        
        choice = safe_input("Enter your challenge number (0 to exit): ").strip()
        if choice == "0":
            print("Exiting Combined Challenges. Goodbye!")
            break
        elif choice in challenges:
            print("\\n------------------------------------")
            # Call the selected function.
            try:
                challenges[choice][0]()
            except (ValueError, TypeError) as exc:
                print('')
                print('Challenge ' + choice + ' needs input that was not supplied '
                      '(' + type(exc).__name__ + ': ' + str(exc) + ').')
                print('Supply the required values on stdin, or run this '
                      'challenge in an interactive terminal.')
            except ZeroDivisionError:
                print('')
                print('Challenge ' + choice + ' divided by zero with the input supplied.')
            safe_input("Press Enter to return to the main menu...")
        else:
            print("Invalid choice. Please try again.")

if __name__ == "__main__":
    main_menu()
`;

// Java — AP Computer Science, Spring 2021 (17 projects)
// source: collectives/garcia_java_collective.java
// sha256: 365846ddcea348a5
export const javaCode = `import java.util.Scanner;      // For getting user input.
import java.text.DecimalFormat; // For number formatting (if needed).
import java.util.Random;       // For generating random numbers (used elsewhere).

public class Main {

    public static void main(String[] args) {
        Scanner scnr = new Scanner(System.in);

        // A bound on unproductive iterations, so that no future edit can turn
        // this loop into the unbounded one measured in the C++ collective.
        int invalidAttempts = 0;
        final int MAX_INVALID_ATTEMPTS = 5;
        // Infinite loop: The program will keep running until the user chooses the exit option.
        while (true) {
            // Display main menu and list all available projects.
            System.out.println("\\n===== Haas Hall Academy Bentonville High School Spring 2021 - Java Projects for AP Computer Science =====");
            System.out.println("Select a project to run:");
            System.out.println(" 1. Pounds to Kilograms Converter");
            System.out.println(" 2. Driving Cost Calculator");
            System.out.println(" 3. Rounding Number Demo");
            System.out.println(" 4. Heads or Tails Coin Flip");
            System.out.println(" 5. Random Element Selector");
            System.out.println(" 6. Java Keywords Exercise (Matrix)");
            System.out.println(" 7. Connect Four Game");
            System.out.println(" 8. Circle Overlap Checker");
            System.out.println(" 9. Pentagon Area Calculator");
            System.out.println("10. Social Security Number Validator");
            System.out.println("11. Character Limit Checker");
            System.out.println("12. University Tuition Calculator");
            System.out.println("13. Maximum Digit Occurrence");
            System.out.println("14. Array Summation Demo");
            System.out.println("15. Return Statement Demo");
            System.out.println("16. Factorial Calculation");
            System.out.println("17. AP Computer Science Final: GPS Program");
            System.out.println(" 0. Exit");
            System.out.print("Enter your choice: ");

            // GUARD: the original called nextInt() unconditionally. On a remote
            // execution host, once the supplied stdin is consumed that call
            // throws NoSuchElementException and the JVM prints a stack trace.
            // That is better than the C++ collective's runaway loop - bounded
            // and diagnosable - but it is still an uncaught crash. Checking
            // first turns it into a deliberate exit.
            if (!scnr.hasNextInt()) {
                if (!scnr.hasNext()) {
                    System.out.println();
                    System.out.println("[input exhausted while reading menu "
                        + "selection; exiting cleanly]");
                    return;
                }
                String junk = scnr.next();
                System.out.println("'" + junk + "' is not a number. "
                    + "Please enter a menu number.");
                if (++invalidAttempts >= MAX_INVALID_ATTEMPTS) {
                    System.out.println("Too many unreadable entries; exiting.");
                    return;
                }
                continue;
            }
            invalidAttempts = 0;

            int choice = scnr.nextInt();  // Reads user's menu choice.
            if (scnr.hasNextLine()) {
                scnr.nextLine();          // Consume any leftover newline.
            }

            // Process the user's selection using a switch-case structure.
            switch (choice) {
                case 1:
                    poundsToKilograms();
                    break;
                case 2:
                    drivingCostCalculator();
                    break;
                case 3:
                    roundingNumberDemo();
                    break;
                case 4:
                    headsOrTails();
                    break;
                case 5:
                    randomElementSelector();
                    break;
                case 6:
                    javaKeywordsExercise();
                    break;
                case 7:
                    connectFourGame();
                    break;
                case 8:
                    circleOverlapChecker();
                    break;
                case 9:
                    pentagonAreaCalculator();
                    break;
                case 10:
                    ssnValidator();
                    break;
                case 11:
                    characterLimitChecker();
                    break;
                case 12:
                    tuitionCalculator();
                    break;
                case 13:
                    maxDigitOccurrence();
                    break;
                case 14:
                    arraySummationDemo();
                    break;
                case 15:
                    returnStatementDemo();
                    break;
                case 16:
                    factorialCalculation();
                    break;
                case 17:
                    gpsProgram();  // Run the new GPS Program.
                    break;
                case 0:
                    System.out.println("Exiting...");
                    scnr.close();
                    return;
                default:
                    System.out.println("Invalid choice. Try again.");
            }
            // Wait for the user to press Enter before showing the menu again.
            System.out.println("\\nPress Enter to return to the menu...");
            scnr.nextLine();
        }
    }

    // 1. Pounds to Kilograms Converter
    static void poundsToKilograms() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nCompSci_APRA-1: POUNDS TO KILOGRAMS CONVERTER");
        System.out.print("How many pounds are there?: ");
        double pounds = scnr.nextDouble();      // Reads input in pounds.
        double kilograms = pounds / 2.2046;       // Converts pounds to kilograms.
        System.out.println("\\nCALCULATING...\\n");
        System.out.println(pounds + " lbs is equivalent to: " + kilograms + " kg");
    }

    // 2. Driving Cost Calculator
    static void drivingCostCalculator() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nCompSci_APRA-2: THE COST OF DRIVING CALCULATOR (MILES PER GALLON)");
        System.out.print(" - How many miles have you driven?: ");
        double distance = scnr.nextDouble();
        System.out.print(" - How many gallons were used?: ");
        double gallonsUsed = scnr.nextDouble();
        System.out.print(" - How much did you pay per gallon?: ");
        double gallonPrice = scnr.nextDouble();
        // Calculate the total driving cost.
        double totalCost = distance * gallonsUsed * gallonPrice;
        System.out.println("\\nCALCULATING...\\n");
        System.out.printf("The total cost for driving under these conditions is: $%.2f\\n", totalCost);
    }

    // 3. Rounding Number Demo
    static void roundingNumberDemo() {
        System.out.println("\\nRounding Number Demo:");
        double exampleNumber = 3.1254555555555;
        System.out.printf("Rounded to two decimal places: %.2f\\n", exampleNumber);
    }

    // 4. Heads or Tails Coin Flip
    static void headsOrTails() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nAPRA-3: HEADS OR TAILS COIN FLIP GAME (RANDOMIZED)");
        System.out.println("[The Computer flips the coin]");
        System.out.print("Enter 'Heads' or 'Tails': ");
        String playerGuess = scnr.nextLine().trim();
        // Normalize input to lowercase and remove periods.
        String normalizedGuess = playerGuess.toLowerCase().replace(".", "");
        int computerSide = (int) (Math.random() * 2) + 1; // 1 = heads, 2 = tails.
        int playerChoice = normalizedGuess.equals("heads") ? 1 : normalizedGuess.equals("tails") ? 2 : 0;

        if (playerChoice == 0) {
            System.out.println("Invalid input. Please enter Heads or Tails.");
            return;
        }

        System.out.println("\\nFlipping the coin...");
        try {
            Thread.sleep(1000);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
        if (playerChoice == computerSide) {
            System.out.println("You won! It's " + (computerSide == 1 ? "Heads" : "Tails") + ".");
            String victory = "| VICTORY |";
            for (int i = 0; i < victory.length(); i++) {
                System.out.print(victory.charAt(i));
                try {
                    Thread.sleep(600);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }
            System.out.println();
        } else {
            System.out.println("You lost! It's " + (computerSide == 1 ? "Heads" : "Tails") + ".");
            String gameOver = "| GAME OVER |";
            for (int i = 0; i < gameOver.length(); i++) {
                System.out.print(gameOver.charAt(i));
                try {
                    Thread.sleep(600);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }
            System.out.println();
        }
    }

    // 5. Random Element Selector
    static void randomElementSelector() {
        System.out.println("\\nRandom Element Selector");
        String[] items = {"Apple", "Banana", "Cherry", "Date", "Elderberry"};
        int randomIndex = (int) (Math.random() * items.length);
        System.out.println("Randomly selected item: " + items[randomIndex]);
    }

    // 6. Java Keywords Exercise (Matrix simulation with typewriter effect)
    static void javaKeywordsExercise() {
        System.out.println();
        System.out.println("Java Keywords Exercise Project: THE MATRIX");
        System.out.println("(NOTE: Do not be alarmed, this is just a movie reference.)");
        System.out.println("-----------------------");
        System.out.println("REBOOTING SYSTEMS... WARNING: YOUR CONNECTION IS NOT SECURE.");
        System.out.println(" - UNKNOWN PUBLISHER ESTABLISHING REMOTE CONNECTION.");
        System.out.println(" - LOCATION BEING TRACKED. SECURITY BREACHED. INFORMATION STOLEN");
        System.out.println(" - COMPUTER IS NOT PROTECTED - YOU ARE NOT SAF3&*!@932771");
        System.out.println(" - error: CAN'T BE IDENTIFI!!!!");
        System.out.println("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
        System.out.println();

        typewriter("Wake up, User...", 2000);
        typewriter("Have you ever felt that something was not right with the world?", 100);
        typewriter("The Matrix has you...", 100);

        int min = 1000, max = 9999;
        int ran1 = (int) (Math.random() * (max - min + 1) + min);
        int ran2 = (int) (Math.random() * (max - min + 1) + min);
        int ran3 = (int) (Math.random() * (max - min + 1) + min);
        int ran4 = (int) (Math.random() * (max - min + 1) + min);
        int ran5 = (int) (Math.random() * (max - min + 1) + min);
        int ran6 = (int) (Math.random() * (max - min + 1) + min);
        int ran7 = (int) (Math.random() * (max - min + 1) + min);
        int ran8 = (int) (Math.random() * (max - min + 1) + min);
        String crazyChars = "^*&+!=";
        String crazyChar2 = "%$@?>";
        System.out.println("    ----    USER FOUND.  ERROR_69: FILE CORRUPTED    ----");
        System.out.println(" __                                                   __");
        System.out.println("| #" + ran1 + "  #" + ran2 + "  #" + ran3 + " |");
        System.out.println("| #" + ran4 + "  #" + crazyChars + " YOU " + crazyChar2 + "  #" + ran5 + " |");
        System.out.println("| #" + ran6 + "  #" + ran7 + "  #" + ran8 + " |");
        System.out.println(" ––                                                      ––");
        typewriter("You're being watched. You're not safe here. Hurry.", 100);
        typewriter("Follow the white bird outside.", 100);
        typewriter("Tick, tock. The clock is ticking User.", 200);
        System.out.println();
        System.out.print("COMMUNICATION TERMINATED ");
    }

    // Helper method for printing text with a typewriter effect.
    static void typewriter(String text, int delay) {
        for (int i = 0; i < text.length(); i++) {
            System.out.print(text.charAt(i));
            try {
                Thread.sleep(delay);  // Pause between each character.
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
            }
        }
        System.out.println();
    }

    // 7. Connect Four Game (using a variant of Mr. Johnson's version)
    static void connectFourGame() {
        Scanner scnr = new Scanner(System.in);
        int[][] board = new int[6][7];  // A board with 6 rows and 7 columns.
        int diskNum = 0;
        System.out.println("\\nConnect Four Game");
        while (true) {
            diskNum++;
            int disk;       // 1 for red, 2 for blue.
            String color;   // Color for display.
            if (diskNum % 2 == 0) {
                color = "\\033[33mred\\033[0m";   // Red disk.
                disk = 1;
            } else {
                color = "\\u001B[34mblue\\033[0m";  // Blue disk.
                disk = 2;
            }
            System.out.print("Please drop a " + color + " disk at column (1-7): ");
            int col = scnr.nextInt() - 1;  // Adjust user input to an index.
            if (col < 0 || col > 6) {
                System.out.println("Invalid column. Try again.");
                continue;
            }
            boolean placed = false;
            // Place the disk in the lowest available row.
            for (int i = board.length - 1; i >= 0; i--) {
                if (board[i][col] == 0) {
                    board[i][col] = disk;
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                System.out.println("This column is full. Try again.");
                continue;
            }
            updateBoard(board);
            // Check if the current move wins the game.
            if (checkWinner(board, disk)) {
                System.out.println("The " + color + " player won with four in a row!");
                break;
            }
            // Check for draw if board is full.
            if (diskNum >= 6 * 7) {
                System.out.println("It is a draw, sorry!");
                break;
            }
        }
    }

    // Method to print the Connect Four board.
    static void updateBoard(int[][] board) {
        System.out.println(" 1 2 3 4 5 6 7 ");  // Display column numbers.
        for (int i = 0; i < board.length; i++) {
            System.out.print("|");
            for (int j = 0; j < board[i].length; j++) {
                String c;
                if (board[i][j] == 1) {
                    c = "\\033[33mX\\033[0m";  // Display red disk.
                } else if (board[i][j] == 2) {
                    c = "\\u001B[34mO\\033[0m";  // Display blue disk.
                } else {
                    c = " ";  // Empty cell.
                }
                System.out.print(c + "|");
            }
            System.out.println();
        }
        System.out.println("---------------");  // Board border.
    }

    // Checks horizontal, vertical, and diagonal win conditions for Connect Four.
    static boolean checkWinner(int[][] board, int disk) {
        // Horizontal check.
        for (int i = 0; i < board.length; i++) {
            int count = 0;
            for (int j = 0; j < board[i].length; j++) {
                if (board[i][j] == disk) {
                    count++;
                    if (count == 4)
                        return true;
                } else {
                    count = 0;
                }
            }
        }
        // Vertical check.
        for (int j = 0; j < 7; j++) {
            int count = 0;
            for (int i = 0; i < board.length; i++) {
                if (board[i][j] == disk) {
                    count++;
                    if (count == 4)
                        return true;
                } else {
                    count = 0;
                }
            }
        }
        // Diagonal check (down-right).
        for (int i = 0; i < board.length - 3; i++) {
            for (int j = 0; j < 7 - 3; j++) {
                if (board[i][j] == disk && board[i + 1][j + 1] == disk &&
                    board[i + 2][j + 2] == disk && board[i + 3][j + 3] == disk)
                    return true;
            }
        }
        // Diagonal check (up-right).
        for (int i = 3; i < board.length; i++) {
            for (int j = 0; j < 7 - 3; j++) {
                if (board[i][j] == disk && board[i - 1][j + 1] == disk &&
                    board[i - 2][j + 2] == disk && board[i - 3][j + 3] == disk)
                    return true;
            }
        }
        return false;
    }

    // 8. Circle Overlap Checker
    static void circleOverlapChecker() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nAPCA-04: GEOMETRY AND COORDINATION - IS CIRCLE #2 OVERLAPPING OR WITHIN #1?");
        System.out.println("CIRCLE #1");
        System.out.print("  - Enter circle1's center x-coordinate: ");
        double x1 = scnr.nextDouble();
        System.out.print("  - Enter circle1's center y-coordinate: ");
        double y1 = scnr.nextDouble();
        System.out.print("  - Enter circle1's radius: ");
        double r1 = scnr.nextDouble();
        System.out.println("\\nCIRCLE #2");
        System.out.print("  - Enter circle2's center x-coordinate: ");
        double x2 = scnr.nextDouble();
        System.out.print("  - Enter circle2's center y-coordinate: ");
        double y2 = scnr.nextDouble();
        System.out.print("  - Enter circle2's radius: ");
        double r2 = scnr.nextDouble();

        // Compute the distance between the centers using the Pythagorean theorem.
        double distance = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
        double radiusSubtraction = Math.abs(r1 - r2);
        double radiusAddition = r1 + r2;
        System.out.print("\\nCALCULATING...");
        try {
            Thread.sleep(500);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
        System.out.println("\\n----------------");
        System.out.println("The unrounded distance between the centers is: " + distance);
        if (distance <= radiusSubtraction)
            System.out.println("Circle #2 is inside Circle #1.");
        else if (distance <= radiusAddition)
            System.out.println("Circle #2 overlaps Circle #1.");
        else
            System.out.println("Circle #2 is out of range from interacting with Circle #1.");
    }

    // 9. Pentagon Area Calculator
    static void pentagonAreaCalculator() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nAPCA-05: GEOMETRIC CALCULATION OF THE AREA OF A PENTAGON");
        System.out.print("Enter the length from the center to a vertex of the pentagon: ");
        double radius = scnr.nextDouble();
        double side = 2 * radius * Math.sin(Math.PI / 5);
        double area = (5 * side * side) / (4 * Math.tan(Math.PI / 5));
        System.out.print("Would you like the number to be rounded? (yes/no): ");
        String choice = scnr.next();
        if (choice.equalsIgnoreCase("no")) {
            System.out.println("The area of the pentagon is: " + area);
        } else {
            System.out.print("To how many decimal places would you like to round it?: ");
            int decimals = scnr.nextInt();
            String format = "%." + decimals + "f";
            System.out.printf("The area of the pentagon is: " + format + "\\n", area);
        }
    }

    // 10. Social Security Number Validator
    static void ssnValidator() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nAPCA-06: SOCIAL SECURITY NUMBER VALIDATION (Format: XXX-XX-XXXX)");
        System.out.print("Enter a SSN: ");
        String ssn = scnr.nextLine().trim();
        if (ssn.length() == 11 && ssn.charAt(3) == '-' && ssn.charAt(6) == '-') {
            String[] parts = ssn.split("-");
            if (parts.length == 3 && parts[0].matches("\\\\d{3}") &&
                parts[1].matches("\\\\d{2}") && parts[2].matches("\\\\d{4}")) {
                System.out.println("The Social Security Number is valid.");
            } else {
                System.out.println("The Social Security Number is invalid.");
            }
        } else if (ssn.length() == 9 && ssn.matches("\\\\d{9}")) {
            System.out.println("The Social Security Number is valid, but you forgot to add hyphens.");
        } else {
            System.out.println("The Social Security Number is invalid.");
        }
    }

    // 11. Character Limit Checker
    static void characterLimitChecker() {
        Scanner scnr = new Scanner(System.in);
        System.out.print("\\nEnter your Name: ");
        String name = scnr.next();
        if (name.length() <= 20)
            System.out.println("Less than or equal to 20 characters.");
        else
            System.out.println("Exceeds 20 characters. Please keep it short.");
    }

    // 12. University Tuition Calculator
    static void tuitionCalculator() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nAPCA-07 (Part 1): UNIVERSITY TUITION CALCULATOR");
        System.out.print("How much is the university tuition? (e.g., 10000.00): ");
        double tuition = scnr.nextDouble();
        System.out.print("What is the percent increase (e.g., 0.05 for 5%)?: ");
        double percentIncrease = scnr.nextDouble();
        System.out.print("How many years will you stay at the university?: ");
        int years = scnr.nextInt();

        double totalCost = 0;
        double currentCost = tuition;
        for (int i = 1; i <= years; i++) {
            System.out.printf("Year %d cost: $%.2f\\n", i, currentCost);
            totalCost += currentCost;
            currentCost = currentCost * (1 + percentIncrease);
        }
        System.out.printf("The total cost over %d years is: $%.2f\\n", years, totalCost);
    }

    // 13. Maximum Digit Occurrence
    static void maxDigitOccurrence() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nAPCA-07 (Part 2): OCCURRENCE OF MAX DIGIT");
        System.out.print("Enter a number (up to 9 digits): ");
        int num = scnr.nextInt();
        int maxDigit = 0, count = 0;
        while (num > 0) {
            int digit = num % 10;
            num /= 10;
            if (digit > maxDigit) {
                maxDigit = digit;
                count = 1;
            } else if (digit == maxDigit) {
                count++;
            }
        }
        System.out.println("The maximum digit is: " + maxDigit);
        System.out.println("It occurs " + count + " times.");
    }

    // 14. Array Summation Demo
    static void arraySummationDemo() {
        int[][] mat = { { 7, 14, 8, 11, 9 }, { 9, 6, 2, 5 } };
        int total = 0;
        for (int r = 0; r < mat.length; r++) {
            for (int c = 0; c < Math.min(mat[r].length, r + 1); c++) {
                total += mat[r][c];
            }
        }
        System.out.println("\\nArray Summation Demo:");
        System.out.println("Total summed: " + total);
    }

    // 15. Return Statement Demo
    static void returnStatementDemo() {
        System.out.println("\\nReturn Statement Demo:");
        int result = exp();
        System.out.println("Result of exp() is: " + result);
    }

    // Sample method to demonstrate a return statement.
    static int exp() {
        int x = 10;
        for (int i = 1; i <= 3; i++) {
            x = x * 10;
        }
        int y = x / 10;
        return y;
    }

    // 16. Factorial Calculation
    static void factorialCalculation() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nFactorial Calculation:");
        System.out.print("Enter a number: ");
        int num = scnr.nextInt();
        int result = factorial(num);
        System.out.println(num + "! = " + result);
    }

    // Recursive method to compute factorial.
    static int factorial(int n) {
        if (n != 0)
            return n * factorial(n - 1);
        else
            return 1;
    }

    // 17. GPS Program
    static void gpsProgram() {
        Scanner scnr = new Scanner(System.in);
        System.out.println("\\nGPS Program");
        System.out.println("This program calculates the distance, initial bearing, and cardinal direction");
        System.out.println("from Location A to Location B, based on latitude and longitude coordinates.");
        
        // Input coordinates for Location A.
        System.out.println("\\nEnter coordinates for Location A:");
        System.out.print("  Latitude (in degrees): ");
        double lat1 = scnr.nextDouble();
        System.out.print("  Longitude (in degrees): ");
        double lon1 = scnr.nextDouble();
        
        // Input coordinates for Location B.
        System.out.println("\\nEnter coordinates for Location B:");
        System.out.print("  Latitude (in degrees): ");
        double lat2 = scnr.nextDouble();
        System.out.print("  Longitude (in degrees): ");
        double lon2 = scnr.nextDouble();
        
        // Convert degrees to radians (for computation).
        double radLat1 = Math.toRadians(lat1);
        double radLon1 = Math.toRadians(lon1);
        double radLat2 = Math.toRadians(lat2);
        double radLon2 = Math.toRadians(lon2);
        
        // Calculate the distance using the Haversine formula.
        // Earth's radius in kilometers (mean radius)
        double R = 6371.0;
        double deltaLat = radLat2 - radLat1;
        double deltaLon = radLon2 - radLon1;
        double a = Math.pow(Math.sin(deltaLat / 2), 2) + 
                   Math.cos(radLat1) * Math.cos(radLat2) * Math.pow(Math.sin(deltaLon / 2), 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        double distance = R * c;  // Distance in kilometers.
        
        // Calculate the initial bearing (forward azimuth) from A to B.
        double y = Math.sin(deltaLon) * Math.cos(radLat2);
        double x = Math.cos(radLat1) * Math.sin(radLat2) - 
                   Math.sin(radLat1) * Math.cos(radLat2) * Math.cos(deltaLon);
        double bearingRadians = Math.atan2(y, x);
        // Convert bearing from radians to degrees and normalize to 0-360.
        double bearingDegrees = (Math.toDegrees(bearingRadians) + 360) % 360;
        
        // Determine the cardinal direction based on the bearing.
        String direction;
        if ((bearingDegrees >= 0 && bearingDegrees < 22.5) || (bearingDegrees >= 337.5 && bearingDegrees < 360))
            direction = "North";
        else if (bearingDegrees >= 22.5 && bearingDegrees < 67.5)
            direction = "Northeast";
        else if (bearingDegrees >= 67.5 && bearingDegrees < 112.5)
            direction = "East";
        else if (bearingDegrees >= 112.5 && bearingDegrees < 157.5)
            direction = "Southeast";
        else if (bearingDegrees >= 157.5 && bearingDegrees < 202.5)
            direction = "South";
        else if (bearingDegrees >= 202.5 && bearingDegrees < 247.5)
            direction = "Southwest";
        else if (bearingDegrees >= 247.5 && bearingDegrees < 292.5)
            direction = "West";
        else // bearing between 292.5 and 337.5.
            direction = "Northwest";
        
        // Display the results.
        System.out.println("\\nCALCULATING GPS data...");
        try {
            Thread.sleep(1000);  // Pause for dramatic effect.
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
        System.out.printf("\\nDistance from Location A to B: %.2f km\\n", distance);
        System.out.printf("Initial Bearing: %.2f°\\n", bearingDegrees);
        System.out.println("Direction: " + direction);
    }
}
`;

// C++ — University of Arkansas PF1, Fall 2023 (2 tools)
// source: collectives/garcia_cpp_collective.cpp
// sha256: d126bb6b1648f3f6
export const cppCode = `#include <iostream>
#include <iomanip>
#include <string>
#include <cmath>    // for floor()
#include <limits>   // for numeric_limits, used to flush a failed cin

// PORTABILITY FIX: M_PI is a POSIX extension, not standard C++. It is absent
// under strict -std=c++17 on some toolchains and under MSVC without
// _USE_MATH_DEFINES. The original compiled only because GCC's gnu++17 dialect
// happens to expose it. Defining the constant explicitly removes the dependency.
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

using namespace std;

// ---------------------------------------------------------------------------
// D5 FIX - input guards.
//
// The original read every value with a bare \`cin >> x\`. When standard input is
// exhausted (the ordinary condition on a remote execution host once the
// supplied input runs out) that operation does not throw and does not block: it
// sets the stream's fail bit and leaves x unmodified. The menu loop never
// inspected that bit, so it printed its prompt, read nothing, printed "Invalid
// option", and repeated - measured at 582,246,587 bytes across 17,525,817 lines
// in five seconds before the sandbox killed the process.
//
// These helpers return false on end-of-input so callers can exit deliberately,
// and clear a recoverable fail state so a single bad token cannot poison every
// later read.
// ---------------------------------------------------------------------------

static bool inputExhausted() {
    return cin.eof();
}

template <typename T>
static bool readValue(T &out) {
    if (cin >> out) {
        return true;
    }
    if (cin.eof()) {
        return false;                       // nothing left to read; caller exits
    }
    cin.clear();                            // recoverable: wrong type supplied
    cin.ignore(numeric_limits<streamsize>::max(), '\\n');
    return false;
}

static void reportNoInput(const char *where) {
    cout << "\\n[input exhausted while reading " << where
         << "; exiting cleanly rather than looping]" << endl;
}

// Function for the Bike Race Calculator Tool
void bikeRaceCalculator() {
    cout << "\\nWelcome to the Bike Race calculator tool!" << endl;
    
    // Part 1: Race Calculations
    cout << "Please input the length of the race in km >> ";
    double raceLength_km;
    if (!readValue(raceLength_km)) { reportNoInput("race length"); return; }
    if (raceLength_km <= 0) {
        cout << "A race needs a positive length. Returning to the menu." << endl;
        return;
    }
    
    // Calculations for water station and bike tire
    int waterStations = static_cast<int>(raceLength_km / 10); // how many water stations are needed
    double bikeTire_diameter_mm = 622;      // assignment-provided bike tire diameter
    double Pi_Approximation = floor(M_PI * 100.0) / 100.0; // rounds Pi down to 2 decimal places
    double bikeTire_circumference = bikeTire_diameter_mm * Pi_Approximation; // calculate circumference
    
    // Calculation for number of pedal rotations to finish the race
    double pedalTo_wheel = 1.6; // average pedal to wheel ratio
    double raceLength_mm = raceLength_km * 1000000; // converting km to mm
    double pedalTimes = raceLength_mm / (bikeTire_circumference * pedalTo_wheel);
    
    // Output calculations to the user
    cout << "\\nThis street biking race is " << raceLength_km << " km in length." << endl;
    cout << "You will need to supply " << waterStations << " water stations for your racers." << endl;
    cout << "The circumference of the bike tire is " << bikeTire_circumference << " mm." << endl;
    cout << "With an average pedal to wheel ratio of " << pedalTo_wheel 
         << ", your racers will have pedaled around " << pedalTimes << " times!" << endl;
    
    // Part 2: Profit and Cost Calculations
    cout << "\\nPlease input number of participants >> ";
    int numParticipants;
    if (!readValue(numParticipants)) { reportNoInput("participant count"); return; }
    if (numParticipants < 0) {
        cout << "Participant count cannot be negative. Returning to the menu." << endl;
        return;
    }
    
    // Profit calculations
    double participationFee = 40.00;
    double grossProfit = participationFee * numParticipants;
    
    // Water station cost calculations
    double waterStation_setup = 62.34; // cost per water station
    double waterStation_Costs = waterStations * waterStation_setup;
    
    // Racer tag cost calculations
    double tagCost = 2.23;
    double racerTags = numParticipants * tagCost;
    
    // Net profit calculation
    double netProfit = grossProfit - waterStation_Costs - racerTags;
    
    // Display profit and cost calculations (setprecision rounds to 2 decimal places)
    cout << "\\nGross profit: $" << fixed << setprecision(2) << grossProfit << endl;
    cout << "Water station costs: $" << fixed << setprecision(2) << waterStation_Costs << endl;
    cout << "Racer tag costs: $" << fixed << setprecision(2) << racerTags << endl;
    cout << "Net profit: $" << fixed << setprecision(2) << netProfit << endl;
    
    cout << "Happy racing!" << endl;
}

// Function for the Scamazon Product Checkout Tool
void scamazonShop() {
    // Product information
    string products[] = {"Let's Potato Chips", "Krispy Crepe", "Ugh Boots", "Mattel Hover Board", "ACME Jet Propelled Unicycle"};
    double prices[] = {1.57, 3.50, 10.75, 399.99, 1000.30};
    
    // Constants
    const double taxRate = 0.095; // 9.5%
    
    // Display product menu
    cout << "\\nWelcome to Scamazon - have we got a deal for you!" << endl;
    cout << "Currently in stock we have: " << endl;
    
    for (int i = 0; i < 5; i++) {
        cout << " [" << char('a' + i) << "] " << products[i] << " $" 
             << fixed << setprecision(2) << prices[i] << endl;
    }
    
    // User chooses a product
    cout << "Choose a product to purchase >> ";
    char choice;
    if (!readValue(choice)) { reportNoInput("product choice"); return; }
    
    string itemChosen;
    double itemPrice = 0.0;
    
    if (choice >= 'a' && choice <= 'e') {
        itemChosen = products[choice - 'a'];
        itemPrice = prices[choice - 'a'];
        cout << "You have added " << itemChosen << " to your cart." << endl;
    } else {
        // Assign a default product if user enters an invalid choice
        itemChosen = "Flubber";
        itemPrice = 19.97;
        cout << "You did not choose a valid option. An item has been placed in your cart for you." << endl;
    }
    
    // Check out
    cout << "Would you like to check out now? (Y/N) >> ";
    char checkoutChoice;
    if (!readValue(checkoutChoice)) { reportNoInput("checkout choice"); return; }
    
    if (checkoutChoice == 'Y' || checkoutChoice == 'y') {
        // Calculate subtotal, tax, and total
        double subtotal = itemPrice;
        double tax = subtotal * taxRate;
        double total = subtotal + tax;
        
        // Display subtotal, tax, and total
        cout << "\\nSubtotal: $" << fixed << setprecision(2) << subtotal << endl;
        cout << "Tax: $" << fixed << setprecision(2) << tax << endl;
        cout << "Total: $" << fixed << setprecision(2) << total << endl;
        
        // Payment options
        cout << "Would you like to pay with cash or card? (cash/card) >> ";
        string paymentMethod;
        if (!readValue(paymentMethod)) { reportNoInput("payment method"); return; }
        
        if (paymentMethod == "cash") {
            cout << "Please input the amount of cash >> ";
            double cashAmount;
            if (!readValue(cashAmount)) { reportNoInput("cash amount"); return; }
            
            if (cashAmount >= total) {
                double change = cashAmount - total;
                cout << "Thank you! You paid $" << fixed << setprecision(2) << cashAmount 
                     << " and your change is $" << fixed << setprecision(2) << change << endl;
            } else {
                cout << "Whoops! You're missing $" << fixed << setprecision(2) 
                     << total - cashAmount << " from your payment of $" 
                     << fixed << setprecision(2) << cashAmount << ". Maybe next time!" << endl;
            }
        } else if (paymentMethod == "card") {
            cout << "Thank you! Your card will be billed $" << fixed << setprecision(2) << total << endl;
        } else {
            cout << "Error! Please try again and submit either cash or card." << endl;
        }
    } else {
        cout << "No problem! Your item has been removed from your cart and put back on the virtual shelf." << endl;
    }
    
    cout << "Thank you for visiting Scamazon - please return soon!" << endl;
}

// Main function offering a menu for the user to choose which project to run
int main() {
    int choice = 0;

    // A second, independent bound. Even if a future edit reintroduces a path
    // that neither reads nor exits, the loop cannot run away: it counts its own
    // unproductive iterations and stops.
    int invalidAttempts = 0;
    const int kMaxInvalidAttempts = 5;
    
    do {
        // Display main menu
        cout << "\\n============================\\n";
        cout << "   University of Arkansas Fall 2023 - C++ Projects for Programming Foundations I\\n";
        cout << "============================\\n";
        cout << "Select an option:\\n";
        cout << " 1. Bike Race Calculator Tool\\n";
        cout << " 2. Scamazon Product Checkout\\n";
        cout << " 3. Exit Program\\n";
        cout << "Enter your choice (1-3) >> ";
        if (!readValue(choice)) {
            if (inputExhausted()) {
                reportNoInput("menu selection");
                return 0;                   // the guard the original lacked
            }
            cout << "That is not a number. Please enter 1, 2 or 3." << endl;
            if (++invalidAttempts >= kMaxInvalidAttempts) {
                cout << "Too many unreadable entries; exiting." << endl;
                return 0;
            }
            continue;
        }
        invalidAttempts = 0;
        
        // Process user selection
        switch (choice) {
            case 1:
                bikeRaceCalculator();
                break;
            case 2:
                scamazonShop();
                break;
            case 3:
                cout << "Goodbye!" << endl;
                break;
            default:
                cout << "Invalid option, please choose again." << endl;
                if (++invalidAttempts >= kMaxInvalidAttempts) {
                    cout << "Too many invalid selections; exiting." << endl;
                    return 0;
                }
                break;
        }
    } while (choice != 3);
    
    return 0;
}
`;

/** Provenance for every embedded program. Surfaced in the UI so the page can
 *  state which revision it is running rather than asserting it is current. */
export const collectiveManifest = [
  {
    "export": "pythonCode",
    "file": "garcia_python_collective.py",
    "sha256": "7798de77083c61d6",
    "lines": 1514,
    "bytes": 60925
  },
  {
    "export": "javaCode",
    "file": "garcia_java_collective.java",
    "sha256": "365846ddcea348a5",
    "lines": 656,
    "bytes": 28440
  },
  {
    "export": "cppCode",
    "file": "garcia_cpp_collective.cpp",
    "sha256": "d126bb6b1648f3f6",
    "lines": 260,
    "bytes": 10745
  }
];
