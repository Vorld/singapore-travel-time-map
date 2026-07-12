# Product Requirements Document

# Singapore Travel Time Map

## 1. Product

Singapore Travel Time Map is a simple tool that helps users understand where they can travel within a selected amount of time from where they live.

A user enters or selects their home location, chooses a travel-time limit, and sees the reachable area on a map.

The product is designed to answer one simple question, and to do it well:

> Where can I get to in Singapore within this amount of time?

## 2. Product Name

**Singapore Travel Time Map**

## 3. Product Goal

Help users quickly understand travel accessibility from a chosen home location in Singapore.

The product should be simple, visual, mobile-friendly, and easy to share.

## 4. Target Users

### Primary Users

People living in Singapore who want to understand how accessible different parts of the island are from their home.

### Example Users

* Students deciding where to live
* Working adults comparing commute convenience
* New residents unfamiliar with Singapore
* Renters evaluating housing locations
* People comparing neighborhoods based on travel convenience
* Property agents researching property convenience
* Urban planners understanding reachability with the current transport network.

## 5. Core User Problem

People often think about location in terms of physical distance, but what matters more is travel time.

A place that looks far on a normal map may be convenient by public transport. A place that looks nearby may be inconvenient due to poor connectivity.

Users need a simple way to see what areas are realistically reachable from where they live. 

## 6. Product Scope

### In Scope

The MVP includes:

* A way for users to enter or select where they stay
* A travel-time selector
* A visible reachable-area boundary on the map
* A simple explanation of what the boundary means
* A shareable map link
* Mobile-friendly usage

Shipped after the MVP (see §18–19):

* A heatmap view showing travel times across the whole island
* Multiple starting points with a shared reachable area

### Out of Scope

The product does not include:

* Turn-by-turn directions
* Route planning
* Fare calculation
* Real-time travel disruptions
* Bus arrival times
* Saved locations
* User accounts
* Login
* Side-by-side commute comparisons
* Advanced filters
* Real estate listings
* Recommendation engine

## 7. Core User Flow

1. User opens Singapore Travel Time Map.
2. User enters or selects where they stay.
3. User selects a travel-time limit.
4. The map displays the reachable area.
5. User adjusts the travel-time limit if needed.
6. User shares the map link if desired.

## 8. Main User Inputs

### 8.1 Home Location

The user should be able to set their home location using one or more simple methods:

* Enter coordinates
* Search for an address or place
* Tap on the map
* Use current location

The selected location should be clearly shown on the map.

### 8.2 Travel-Time Limit

The user should be able to choose a travel-time limit in 15 minute intervals:

* 15 minutes
* 30 minutes
* 45 minutes (Default)
* 60 minutes
* 75 minutes
* 90 minutes

## 9. Main Output

The app displays a reachable-area boundary on the map.

The boundary represents:

> Places in Singapore that are estimated to be reachable from the selected location within the selected travel time.

The map should make the reachable area visually obvious.

## 10. User-Facing Language

Use simple language throughout the product.

Preferred terms:

* Where do you stay?
* Travel time
* Within 45 min
* Reachable area
* Share map

Avoid technical terms:

* Isochrone
* Accessibility polygon
* Transit topology
* Mobility surface
* Network analysis
* Routing engine

## 11. MVP Screens

### 11.1 Main Map Screen

The main screen should contain:

* Search or location input
* Map
* Home location marker
* Travel-time selector
* Reachable-area boundary
* Share button

### 11.2 Empty State

Before the user selects a location, the app should explain the product clearly.

### 11.3 Selected Location State

After the user selects a location, the app should show:

* Home location marker
* Selected travel time
* Reachable area
* Short explanation of the result

### 11.4 Error State

If the app cannot calculate a reachable area, show an error clearly.

Example copy:

> We could not calculate a reachable area for this location. Try another point in Singapore.

## 12. Sharing Requirements

The app should be easy to share.

A shared link should preserve:

* Selected home location
* Selected travel-time limit
* Current map result

The recipient opening the link should see the same reachable-area view.

No account should be required to share or open a shared link.

## 13. Mobile Requirements

The product must work well on mobile.

Mobile priorities:

* Large touch targets
* Easy location entry
* Slider reachable with one hand
* Minimal controls
* Clear map visibility
* Fast interaction
* No cluttered menus

The travel-time selector should remain easy to access because it is a core part of the product.

## 14. Desktop Requirements

The desktop version should support the same core flow:

* Select location
* Adjust travel time
* View boundary
* Share result

Desktop can use more screen space, but should not introduce unnecessary complexity.

## 15. Product Principles

### 15.1 Keep It Simple

The app should do one thing well: show where someone can travel within a chosen time.

### 15.2 Make the Map the Product

The map should be the main interface. Controls should support the map, not compete with it.

### 15.3 Avoid Journey Planner Complexity

The app should not become a route planner. It should not try to answer every transport question.

### 15.4 Make Sharing Frictionless

Users should be able to share a result without logging in or saving anything manually.

## 16. MVP Success Criteria

The MVP is successful if users can:

* Open the app
* Set their home location
* Select a travel-time limit
* Understand the reachable area shown on the map
* Adjust the travel time easily
* Share the result with someone else

## 17. Key Metrics

### Activation

* Percentage of users who select a home location
* Percentage of users who adjust the travel-time selector

### Engagement

* Number of travel-time changes per session
* Number of map interactions per session
* Time spent viewing result

### Sharing

* Percentage of sessions where the user shares a link
* Number of shared links opened

### Usability

* Percentage of users who successfully generate a reachable area
* Error rate when selecting a location
* Mobile completion rate

## 18. Heatmap Mode (Shipped)

Users can toggle between two views of the same result.

### Boundary Mode (default)

Answers:

> Where can I get to within this time?

### Heatmap Mode

Answers:

> How long does it take to get to different parts of Singapore?

With multiple starting points, each colour shows the longest journey from any
start — in other words, the time everyone needs to allow to reach that place.
The final `90+` band includes longer reachable journeys.

Heatmap mode is optional and does not replace the simple boundary experience.
The toggle must stay a single, obvious control. Switching views should not
lose the selected location or travel time.

## 19. Multiple Starting Points (Shipped)

Users can add more than one starting point. Boundary mode then shows the area
reachable from **every** starting point within the selected time; heatmap mode
shows how long everyone needs to allow to reach each place.

Example use cases:

* Two friends finding where they can meet within 45 minutes of both homes
* A couple looking for a neighbourhood convenient to both workplaces

Adding people should feel as simple as setting the first location. A shared
link preserves all starting points and the selected time. The single-start
experience remains the default and must stay as simple as before.

## 20. MVP Definition

The first version should be limited to:

> One origin, one travel-time selector, one reachable-area boundary, one shareable link.

Anything outside that should be deferred unless it directly improves this core experience.
