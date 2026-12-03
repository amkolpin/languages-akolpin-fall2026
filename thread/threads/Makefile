CXX ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -pedantic -pthread

plant_reminders: plant_reminders.cpp
	$(CXX) $(CXXFLAGS) $< -o $@

# Same program built with ThreadSanitizer, which reports data races at run time.
tsan: plant_reminders.cpp
	$(CXX) -std=c++17 -g -O1 -Wall -Wextra -pthread -fsanitize=thread $< -o plant_reminders_tsan

clean:
	rm -f plant_reminders plant_reminders_tsan

.PHONY: tsan clean
