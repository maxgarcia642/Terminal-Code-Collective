#include <iostream>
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
// The original read every value with a bare `cin >> x`. When standard input is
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
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    return false;
}

static void reportNoInput(const char *where) {
    cout << "\n[input exhausted while reading " << where
         << "; exiting cleanly rather than looping]" << endl;
}

// Function for the Bike Race Calculator Tool
void bikeRaceCalculator() {
    cout << "\nWelcome to the Bike Race calculator tool!" << endl;
    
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
    cout << "\nThis street biking race is " << raceLength_km << " km in length." << endl;
    cout << "You will need to supply " << waterStations << " water stations for your racers." << endl;
    cout << "The circumference of the bike tire is " << bikeTire_circumference << " mm." << endl;
    cout << "With an average pedal to wheel ratio of " << pedalTo_wheel 
         << ", your racers will have pedaled around " << pedalTimes << " times!" << endl;
    
    // Part 2: Profit and Cost Calculations
    cout << "\nPlease input number of participants >> ";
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
    cout << "\nGross profit: $" << fixed << setprecision(2) << grossProfit << endl;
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
    cout << "\nWelcome to Scamazon - have we got a deal for you!" << endl;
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
        cout << "\nSubtotal: $" << fixed << setprecision(2) << subtotal << endl;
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
        cout << "\n============================\n";
        cout << "   University of Arkansas Fall 2023 - C++ Projects for Programming Foundations I\n";
        cout << "============================\n";
        cout << "Select an option:\n";
        cout << " 1. Bike Race Calculator Tool\n";
        cout << " 2. Scamazon Product Checkout\n";
        cout << " 3. Exit Program\n";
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
